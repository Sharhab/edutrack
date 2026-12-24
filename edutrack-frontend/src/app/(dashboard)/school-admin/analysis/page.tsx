"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity, BookOpen, CalendarCheck, Download, GraduationCap,
  RefreshCw, Users, TrendingUp, AlertTriangle, BarChart3,
} from "lucide-react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import api from "../../../../lib/axios";
import { getClassOptions, getSessions, getTerms, type OptionItem } from "../../../../lib/options";
import { useTenant } from "../../../../components/tenant/TenantProvider";

type Row = {
  _id?: string;
  total?: number;
  grade?: string;
  status?: string;
  published?: boolean;
  classId?: string | { _id?: string; name?: string };
  className?: string;
  subjectId?: string | { _id?: string; name?: string };
  subjectName?: string;
  studentId?: string | { _id?: string };
};
type AttendanceRow = { status?: string; classId?: string | { _id?: string; name?: string } };
type Metric = { label: string; value: string; detail: string; icon: typeof Users; tone: string };

function idOf(value: any) { return String(value?._id || value || ""); }
function nameOf(value: any) { return String(value?.name || "Unassigned"); }
function percent(value: number) { return `${value.toFixed(1)}%`; }

function BarList({ title, rows }: { title: string; rows: { label: string; value: number }[] }) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <h2 className="mb-4 text-base font-bold text-slate-900 dark:text-white">{title}</h2>
      {rows.length ? <div className="space-y-4">
        {rows.map((row) => <div key={row.label}>
          <div className="mb-1 flex justify-between gap-3 text-sm">
            <span className="truncate text-slate-600 dark:text-slate-300">{row.label}</span>
            <strong className="text-slate-900 dark:text-white">{row.value.toFixed(1)}%</strong>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div className="h-full rounded-full bg-cyan-600" style={{ width: `${Math.max(0, Math.min(100, row.value / max * 100))}%` }} />
          </div>
        </div>)}
      </div> : <p className="text-sm text-slate-500">No result records for this selection.</p>}
    </section>
  );
}

export default function SchoolAnalysisPage() {
  const { tenant } = useTenant();
  const [sessions, setSessions] = useState<OptionItem[]>([]);
  const [terms, setTerms] = useState<OptionItem[]>([]);
  const [classes, setClasses] = useState<OptionItem[]>([]);
  const [sessionId, setSessionId] = useState("");
  const [termId, setTermId] = useState("");
  const [classId, setClassId] = useState("");
  const [results, setResults] = useState<Row[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRow[]>([]);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([getSessions(), getTerms(), getClassOptions()])
      .then(([sessionOptions, termOptions, classOptions]) => {
        if (!active) return;
        setSessions(sessionOptions);
        setTerms(termOptions);
        setClasses(classOptions);
        const current = sessionOptions.find((item) => item.isCurrent) || sessionOptions[0];
        setSessionId(current?._id || "");
      })
      .catch((err: any) => active && setError(err?.response?.data?.message || "Unable to load school options."))
      .finally(() => active && setLoadingOptions(false));
    return () => { active = false; };
  }, []);

  const availableTerms = useMemo(() => terms.filter((term) => {
    const linkedSession = idOf((term as any).sessionId);
    return !linkedSession || linkedSession === sessionId;
  }), [terms, sessionId]);

  useEffect(() => {
    if (!availableTerms.some((term) => term._id === termId)) {
      const current = availableTerms.find((term) => term.isCurrent) || availableTerms[0];
      setTermId(current?._id || "");
    }
  }, [availableTerms, termId]);

  const loadAnalysis = useCallback(async () => {
    if (!sessionId || !termId) {
      setResults([]);
      setAttendance([]);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const params = { sessionId, termId, ...(classId ? { classId } : {}) };
      const [resultResponse, attendanceResponse] = await Promise.all([
        api.get("/results", { params }),
        api.get("/attendance", { params }),
      ]);
      const rawResults = resultResponse.data?.data;
      const rawAttendance = attendanceResponse.data?.data;
      setResults(Array.isArray(rawResults) ? rawResults : []);
      setAttendance(Array.isArray(rawAttendance) ? rawAttendance : Array.isArray(rawAttendance?.records) ? rawAttendance.records : []);
    } catch (err: any) {
      setResults([]);
      setAttendance([]);
      setError(err?.response?.data?.message || "Could not load analysis for this academic period.");
    } finally {
      setLoading(false);
    }
  }, [sessionId, termId, classId]);

  useEffect(() => { void loadAnalysis(); }, [loadAnalysis]);

  const completed = results.filter((row) => Number.isFinite(Number(row.total)));
  const average = completed.length ? completed.reduce((sum, row) => sum + Number(row.total || 0), 0) / completed.length : 0;
  const uniqueStudents = new Set(results.map((row) => idOf(row.studentId)).filter(Boolean)).size;
  const uniqueSubjects = new Set(results.map((row) => idOf(row.subjectId)).filter(Boolean)).size;
  const published = results.filter((row) => row.status === "published" || row.published).length;
  const present = attendance.filter((row) => row.status === "present").length;
  const attendanceRate = attendance.length ? present / attendance.length * 100 : 0;
  const gradeRows = ["A", "B", "C", "D", "E", "F"].map((grade) => ({
    label: `Grade ${grade}`,
    value: results.filter((row) => String(row.grade || "").trim().toUpperCase() === grade).length,
  })).filter((row) => row.value > 0);
  const subjectRows = useMemo(() => {
    const grouped = new Map<string, { total: number; count: number }>();
    results.forEach((row) => {
      const key = row.subjectName || nameOf(row.subjectId);
      const item = grouped.get(key) || { total: 0, count: 0 };
      item.total += Number(row.total || 0); item.count += 1; grouped.set(key, item);
    });
    return [...grouped.entries()].map(([label, item]) => ({ label, value: item.count ? item.total / item.count : 0 })).sort((a, b) => b.value - a.value);
  }, [results]);
  const classRows = useMemo(() => {
    const grouped = new Map<string, { total: number; count: number }>();
    results.forEach((row) => {
      const key = row.className || nameOf(row.classId);
      const item = grouped.get(key) || { total: 0, count: 0 };
      item.total += Number(row.total || 0); item.count += 1; grouped.set(key, item);
    });
    return [...grouped.entries()].map(([label, item]) => ({ label, value: item.count ? item.total / item.count : 0 })).sort((a, b) => b.value - a.value);
  }, [results]);
  const metrics: Metric[] = [
    { label: "Students with results", value: uniqueStudents.toLocaleString(), detail: `${results.length.toLocaleString()} subject results recorded`, icon: GraduationCap, tone: "text-blue-600 bg-blue-50" },
    { label: "Average score", value: percent(average), detail: `${completed.length.toLocaleString()} scored records`, icon: TrendingUp, tone: "text-emerald-600 bg-emerald-50" },
    { label: "Attendance rate", value: attendance.length ? percent(attendanceRate) : "—", detail: attendance.length ? `${present.toLocaleString()} present records` : "No attendance records", icon: CalendarCheck, tone: "text-violet-600 bg-violet-50" },
    { label: "Subjects assessed", value: uniqueSubjects.toLocaleString(), detail: `${published.toLocaleString()} published results`, icon: BookOpen, tone: "text-amber-600 bg-amber-50" },
  ];

  const exportPdf = () => {
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text("School Analysis Report", 14, 18);
    doc.setFontSize(10);
    doc.text(tenant?.schoolName || "School", 14, 25);
    const session = sessions.find((item) => item._id === sessionId)?.name || "—";
    const term = availableTerms.find((item) => item._id === termId)?.name || "—";
    doc.text(`Academic period: ${session} · ${term}`, 14, 32);
    doc.text(`Class: ${classes.find((item) => item._id === classId)?.name || "All classes"}`, 14, 38);
    autoTable(doc, {
      startY: 45,
      head: [["Metric", "Value"]],
      body: [
        ["Students with results", String(uniqueStudents)],
        ["Average score", percent(average)],
        ["Attendance rate", attendance.length ? percent(attendanceRate) : "No records"],
        ["Subjects assessed", String(uniqueSubjects)],
        ["Published results", String(published)],
      ],
    });
    const y = (doc as any).lastAutoTable?.finalY || 100;
    autoTable(doc, { startY: y + 8, head: [["Subject", "Average score"]], body: subjectRows.map((row) => [row.label, percent(row.value)]) });
    const y2 = (doc as any).lastAutoTable?.finalY || y + 20;
    autoTable(doc, { startY: y2 + 8, head: [["Class", "Average score"]], body: classRows.map((row) => [row.label, percent(row.value)]) });
    doc.save("edutrack-school-analysis.pdf");
  };

  if (loadingOptions) return <div className="p-8 text-sm text-slate-500">Loading school analysis…</div>;

  return (
    <main className="space-y-6">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-cyan-600">EduTrack insights</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">School Analysis</h1>
          <p className="mt-1 text-sm text-slate-500">Understand academic performance and attendance using your school records.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => void loadAnalysis()} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"><RefreshCw size={16} /> Refresh</button>
          <button onClick={exportPdf} disabled={!results.length && !attendance.length} className="inline-flex items-center gap-2 rounded-xl bg-cyan-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-cyan-700 disabled:opacity-50"><Download size={16} /> Export PDF</button>
        </div>
      </header>

      <section className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-3 dark:border-slate-800 dark:bg-slate-900">
        <label className="text-sm font-medium text-slate-600 dark:text-slate-300">Academic session
          <select value={sessionId} onChange={(event) => setSessionId(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white">
            <option value="">Select session</option>{sessions.map((item) => <option key={item._id} value={item._id}>{item.name}{item.isCurrent ? " (Current)" : ""}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium text-slate-600 dark:text-slate-300">Academic term
          <select value={termId} onChange={(event) => setTermId(event.target.value)} disabled={!sessionId} className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-slate-900 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-white">
            <option value="">Select term</option>{availableTerms.map((item) => <option key={item._id} value={item._id}>{item.name}{item.isCurrent ? " (Current)" : ""}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium text-slate-600 dark:text-slate-300">Class
          <select value={classId} onChange={(event) => setClassId(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white">
            <option value="">All classes</option>{classes.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}
          </select>
        </label>
      </section>

      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
      {loading && <p className="text-sm text-slate-500">Updating analysis for the selected period…</p>}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => { const Icon = metric.icon; return <article key={metric.label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${metric.tone}`}><Icon size={20} /></div>
          <p className="mt-4 text-sm text-slate-500">{metric.label}</p><p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{loading ? "…" : metric.value}</p><p className="mt-1 text-xs text-slate-500">{metric.detail}</p>
        </article>; })}
      </section>

      {!loading && !results.length && !attendance.length ? <section className="rounded-2xl border border-dashed border-slate-300 p-10 text-center dark:border-slate-700">
        <BarChart3 className="mx-auto text-slate-400" size={32} /><h2 className="mt-3 font-semibold text-slate-800 dark:text-white">No analysis data yet</h2><p className="mt-1 text-sm text-slate-500">Once results and attendance are recorded for this session and term, your school analysis will appear here.</p>
      </section> : <>
        <section className="grid gap-4 xl:grid-cols-2">
          <BarList title="Subject performance · average score" rows={subjectRows} />
          <BarList title="Class performance · average score" rows={classRows} />
        </section>
        <section className="grid gap-4 xl:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-4 font-bold text-slate-900 dark:text-white">Grade distribution</h2>
            {gradeRows.length ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{gradeRows.map((item) => <div key={item.label} className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800"><p className="text-sm text-slate-500">{item.label}</p><p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{item.value}</p></div>)}</div> : <p className="text-sm text-slate-500">No grade values are available in the selected results.</p>}
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-4 font-bold text-slate-900 dark:text-white">Attendance breakdown</h2>
            {attendance.length ? <div className="space-y-4">{(["present", "absent", "late"] as const).map((status) => { const count = attendance.filter((item) => item.status === status).length; return <div key={status}><div className="mb-1 flex justify-between text-sm"><span className="capitalize text-slate-600 dark:text-slate-300">{status}</span><strong className="text-slate-900 dark:text-white">{count} · {percent(count / attendance.length * 100)}</strong></div><div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className={`h-full rounded-full ${status === "present" ? "bg-emerald-500" : status === "absent" ? "bg-rose-500" : "bg-amber-500"}`} style={{ width: `${count / attendance.length * 100}%` }} /></div></div>; })}</div> : <p className="text-sm text-slate-500">No attendance records for this academic period.</p>}
          </div>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2"><Activity className="text-cyan-600" size={19} /><h2 className="font-bold text-slate-900 dark:text-white">Key observations</h2></div>
          <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-300">
            {subjectRows[0] && <li>• Highest subject average: <strong>{subjectRows[0].label}</strong> ({percent(subjectRows[0].value)}).</li>}
            {subjectRows.length > 1 && <li>• Subject needing attention: <strong>{subjectRows[subjectRows.length - 1].label}</strong> ({percent(subjectRows[subjectRows.length - 1].value)}).</li>}
            {classRows[0] && <li>• Highest class average: <strong>{classRows[0].label}</strong> ({percent(classRows[0].value)}).</li>}
            {attendance.length > 0 && <li>• Attendance recorded as present: <strong>{percent(attendanceRate)}</strong>.</li>}
            {!subjectRows.length && !classRows.length && <li>• Add academic results to generate subject and class observations.</li>}
          </ul>
          <p className="mt-4 flex items-start gap-2 text-xs text-amber-700 dark:text-amber-300"><AlertTriangle size={14} className="mt-0.5 shrink-0" /> Observations are calculated from available records only. They are not AI-generated recommendations or a substitute for reviewing individual student progress.</p>
        </section>
      </>}
    </main>
  );
}
