"use client";

import { useEffect, useMemo, useState } from "react";
import { Printer, RefreshCw } from "lucide-react";
import api from "../../../../../lib/axios";

type Item = { _id: string; name: string; isCurrent?: boolean };
type Period = { _id: string; name: string; startTime: string; endTime: string; isBreak?: boolean; isActive?: boolean };
type Entry = {
  _id: string;
  classId: string | { _id: string; name?: string };
  subjectId: string | { _id: string; name?: string };
  teacherId: string | { _id: string; firstName?: string; middleName?: string; lastName?: string; name?: string };
  day: string; periodId: string; startTime: string; endTime: string;
};
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
function arr<T>(r: any, keys: string[] = []): T[] {
  const d = r?.data?.data ?? r?.data ?? [];
  if (Array.isArray(d)) return d;
  for (const k of keys) if (Array.isArray(d?.[k])) return d[k];
  return [];
}
function id(v: any) { return typeof v === "string" ? v : v?._id || ""; }
function name(v: any, fallback: string) {
  if (!v) return fallback;
  if (typeof v === "string") return fallback;
  return v.name || [v.firstName, v.middleName, v.lastName].filter(Boolean).join(" ") || fallback;
}
export default function PrintAllTimetablesPage() {
  const [sessions, setSessions] = useState<Item[]>([]);
  const [terms, setTerms] = useState<Item[]>([]);
  const [classes, setClasses] = useState<Item[]>([]);
  const [sessionId, setSessionId] = useState("");
  const [termId, setTermId] = useState("");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [periods, setPeriods] = useState<Period[]>([]);
  const [days, setDays] = useState<string[]>([]);
  const [schoolName, setSchoolName] = useState("School");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const [sr, cr, school] = await Promise.all([api.get("/sessions"), api.get("/classes"), api.get("/schools")]);
        const ss = arr<Item>(sr, ["sessions"]);
        setSessions(ss);
        setClasses(arr<Item>(cr, ["classes"]));
        const current = ss.find(x => x.isCurrent) || ss[0];
        if (current) setSessionId(current._id);
        const sd = school?.data?.data ?? school?.data;
        setSchoolName(sd?.schoolName || sd?.name || sd?.school?.name || "School");
      } catch (e: any) { setError(e?.response?.data?.message || "Could not load school timetable information."); }
    })();
  }, []);

  useEffect(() => {
    if (!sessionId) { setTerms([]); setTermId(""); return; }
    (async () => {
      try {
        const r = await api.get("/terms", { params: { sessionId } });
        const list = arr<Item>(r, ["terms"]);
        setTerms(list);
        const current = list.find(x => x.isCurrent) || list[0];
        setTermId(current?._id || "");
      } catch (e: any) { setTerms([]); setTermId(""); setError(e?.response?.data?.message || "Could not load terms."); }
    })();
  }, [sessionId]);

  useEffect(() => {
    if (!sessionId || !termId) { setEntries([]); setPeriods([]); setDays([]); return; }
    (async () => {
      try {
        setLoading(true); setError("");
        const [settingResponse, timetableResponse] = await Promise.all([
          api.get("/timetable-settings", { params: { sessionId, termId } }),
          api.get("/timetables", { params: { sessionId, termId, isActive: true } }),
        ]);
        const setting = settingResponse?.data?.data ?? settingResponse?.data;
        setPeriods((setting?.periods || []).filter((p: Period) => p.isActive !== false));
        setDays(DAYS.filter(day => (setting?.days || []).includes(day)));
        setEntries(arr<Entry>(timetableResponse, ["entries", "timetables"]));
      } catch (e: any) {
        setEntries([]); setPeriods([]); setDays([]);
        setError(e?.response?.data?.message || "Could not load timetables.");
      } finally { setLoading(false); }
    })();
  }, [sessionId, termId]);

  const session = sessions.find(x => x._id === sessionId);
  const term = terms.find(x => x._id === termId);
  const populatedClasses = useMemo(() => classes.filter(c => entries.some(e => id(e.classId) === c._id)), [classes, entries]);

  function entryFor(classId: string, day: string, period: Period) {
    return entries.find(e => id(e.classId) === classId && e.day === day && id(e.periodId) === period._id);
  }

  return (
    <div className="space-y-5 text-white bulk-timetable-print">
      <div className="print:hidden">
        <h1 className="text-2xl font-semibold">Print All Class Timetables</h1>
        <p className="mt-1 text-sm text-white/60">Create one printable page for every class with a published timetable.</p>
      </div>
      {error && <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300 print:hidden">{error}</div>}
      <div className="grid gap-4 rounded-2xl border border-white/10 bg-white/5 p-5 md:grid-cols-2 print:hidden">
        <label className="text-sm">Session
          <select className="input mt-2 w-full" value={sessionId} onChange={e => setSessionId(e.target.value)}>
            <option value="">Select session</option>{sessions.map(x => <option key={x._id} value={x._id}>{x.name}</option>)}
          </select>
        </label>
        <label className="text-sm">Term
          <select className="input mt-2 w-full" value={termId} onChange={e => setTermId(e.target.value)} disabled={!sessionId}>
            <option value="">Select term</option>{terms.map(x => <option key={x._id} value={x._id}>{x.name}</option>)}
          </select>
        </label>
        <div className="md:col-span-2 flex items-center justify-between gap-3">
          <p className="text-sm text-white/50">{populatedClasses.length} class timetable(s) available</p>
          <button type="button" onClick={() => window.print()} disabled={loading || !populatedClasses.length} className="btn-primary inline-flex items-center gap-2 disabled:opacity-50"><Printer size={17}/> Print all / Save PDF</button>
        </div>
      </div>
      {loading && <div className="flex items-center gap-2 text-sm text-white/60 print:hidden"><RefreshCw className="animate-spin" size={16}/> Loading timetables...</div>}
      {!loading && !populatedClasses.length && sessionId && termId && <p className="rounded-xl border border-white/10 p-6 text-center text-sm text-white/50 print:hidden">No class timetables are available for this session and term.</p>}
      {populatedClasses.map((schoolClass, classIndex) => (
        <section key={schoolClass._id} className="bulk-class-page rounded-xl border border-white/15 bg-white p-5 text-slate-900">
          <header className="mb-4 text-center">
            <h2 className="text-xl font-bold">{schoolName}</h2>
            <p className="text-sm">{session?.name || ""}{term?.name ? " • " + term.name : ""}</p>
            <h3 className="mt-2 text-lg font-semibold">{schoolClass.name} Timetable</h3>
          </header>
          <table className="w-full table-fixed border-collapse text-center text-xs">
            <thead><tr><th className="w-28 border border-slate-400 bg-slate-100 p-2">Period</th>{days.map(day => <th key={day} className="border border-slate-400 bg-slate-100 p-2">{day}</th>)}</tr></thead>
            <tbody>{periods.map(period => <tr key={period._id}>
              <th className="border border-slate-400 bg-slate-50 p-2 text-left">{period.name}<span className="block font-normal">{period.startTime}–{period.endTime}</span></th>
              {days.map(day => {
                const entry = entryFor(schoolClass._id, day, period);
                return <td key={day} className="h-16 border border-slate-400 p-1">
                  {period.isBreak ? <strong>BREAK</strong> : entry ? <><strong className="block">{name(entry.subjectId, "Subject")}</strong><span className="mt-1 block">{name(entry.teacherId, "Teacher")}</span></> : <span className="text-slate-400">Free</span>}
                </td>;
              })}
            </tr>)}</tbody>
          </table>
          <footer className="mt-3 flex justify-between text-[10px] text-slate-500"><span>Generated by EduTrack</span><span>{classIndex + 1} / {populatedClasses.length}</span></footer>
        </section>
      ))}
      <style jsx global>{`
        @media print {
          @page { size: A4 landscape; margin: 8mm; }
          body { background: #fff !important; color: #111 !important; }
          .bulk-class-page { border: 0 !important; border-radius: 0 !important; box-shadow: none !important; padding: 0 !important; margin: 0 !important; break-after: page; page-break-after: always; }
          .bulk-class-page:last-child { break-after: auto; page-break-after: auto; }
          .bulk-class-page table { font-size: 9px !important; }
          .bulk-class-page td { height: 52px !important; }
        }
      `}</style>
    </div>
  );
}
