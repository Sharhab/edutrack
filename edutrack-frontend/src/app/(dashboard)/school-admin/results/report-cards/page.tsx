"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { FileText, Loader2 } from "lucide-react";

import {
  getSessions,
  getTerms,
  getClassOptions,
} from "../../../../../lib/options";

import api from "../../../../../lib/axios";
import { useAuth } from "../../../../../components/providers/AuthProvider";
import { useReportCard } from "../../../../../hooks/useReportCard";

import type { ReportCardFilter } from "../../../../../types/report-card";

/* =========================================
   TYPES
========================================= */

type OptionItem = {
  _id: string;
  name: string;
  isCurrent?: boolean;
  sessionId?: string;
};

type Student = {
  _id: string;
  firstName: string;
  middleName?: string;
  lastName: string;
  admissionNumber: string;
};

/* =========================================
   PAGE
========================================= */

export default function ReportCardsDashboardPage() {
  const { user } = useAuth();
  const activeSchoolId = user?.schoolId ? String(user.schoolId) : "";
  const router = useRouter();

  const {
    fetchStudentReportCard,
    fetchClassReport,
    fetchClassReportCardsBundle,
    reportCard,
    classReport,
    reportBundle,
    loading,
    classLoading,
    bundleLoading,
    error,
    reset,
  } = useReportCard();

  /* ================= DATA ================= */

  const [sessions, setSessions] = useState<OptionItem[]>([]);
  const [terms, setTerms] = useState<OptionItem[]>([]);
  const [classes, setClasses] = useState<OptionItem[]>([]);
  const [students, setStudents] = useState<Student[]>([]);

  /* ================= LOADING ================= */

  const [loadingStudents, setLoadingStudents] = useState(false);
  const [generating, setGenerating] = useState(false);

  /* ================= STATE ================= */

  const [selectedSession, setSelectedSession] = useState("");
  const [selectedTerm, setSelectedTerm] = useState("");
  const [selectedClass, setSelectedClass] = useState("");
  const [selectedStudent, setSelectedStudent] = useState("");
  const [fixedSampleStudentId, setFixedSampleStudentId] = useState("");
  const [fixedSampleClassId, setFixedSampleClassId] = useState("");
  const [sampleLookupLoading, setSampleLookupLoading] = useState(false);
  const [search, setSearch] = useState("");

  const [viewMode, setViewMode] = useState<"student" | "class" | "bundle">(
    "student"
  );
  const [billingMode, setBillingMode] = useState("");

  /* =========================================
     LOAD OPTIONS
  ========================================= */

  useEffect(() => {
    setSessions([]);
    setTerms([]);
    setClasses([]);
    setStudents([]);
    setSelectedSession("");
    setSelectedTerm("");
    setSelectedClass("");
    setSelectedStudent("");
    setBillingMode("");
    reset();
    if (!activeSchoolId) return;

    const loadOptions = async () => {
      try {
        const [s, t, c] = await Promise.all([
          getSessions(),
          getTerms(),
          getClassOptions(),
        ]);

        setSessions(s || []);
        setTerms(t || []);
        setClasses(c || []);
        const currentSession = (s || []).find((item: OptionItem) => item.isCurrent) || (s || [])[0];
        if (currentSession?._id) {
          setSelectedSession(currentSession._id);
          const sessionTerms = (t || []).filter((item: OptionItem) => !item.sessionId || String(item.sessionId) === String(currentSession._id));
          const currentTerm = sessionTerms.find((item: OptionItem) => item.isCurrent) || sessionTerms[0];
          if (currentTerm?._id) setSelectedTerm(currentTerm._id);
        }
      } catch (err) {
        console.error("Failed loading options", err);
      }
    };

    loadOptions();
  }, [activeSchoolId, reset]);

  useEffect(() => {
    let active = true;
    api.get("/billing/current").then((response) => {
      const payload = response.data?.data ?? response.data;
      if (active) setBillingMode(payload?.billingMode === "group" ? "group" : "report_card_termly");
    }).catch((err) => console.error("Failed to load billing mode", err));
    return () => { active = false; };
  }, [activeSchoolId]);

  useEffect(() => {
    let active = true;
    setFixedSampleStudentId("");
    setFixedSampleClassId("");
    if (billingMode !== "report_card_termly" || !selectedSession || !selectedTerm) return;
    setSampleLookupLoading(true);
    api.get("/report-cards/admin-sample", { params: { sessionId: selectedSession, termId: selectedTerm } })
      .then((response) => {
        if (!active) return;
        const payload = response.data?.data ?? response.data;
        setFixedSampleStudentId(payload?.sampleStudentId ? String(payload.sampleStudentId) : "");
        setFixedSampleClassId(payload?.sampleClassId ? String(payload.sampleClassId) : "");
        if (payload?.sampleClassId) setSelectedClass(String(payload.sampleClassId));
      })
      .catch((err) => console.error("Failed to load the fixed admin sample", err))
      .finally(() => { if (active) setSampleLookupLoading(false); });
    return () => { active = false; };
  }, [billingMode, selectedSession, selectedTerm]);

  const handleGenerateSample = async () => {
    const sampleStudentId = fixedSampleStudentId || selectedStudent;
    if (!selectedSession || !selectedTerm || !sampleStudentId || generating) return;
    setGenerating(true);
    try {
      await fetchStudentReportCard(sampleStudentId, { sessionId: selectedSession, termId: selectedTerm, classId: selectedClass, studentId: sampleStudentId });
      router.push("/school-admin/results/report-cards/" + sampleStudentId + "?sessionId=" + selectedSession + "&termId=" + selectedTerm);
    } catch (err) { console.error("Sample report-card generation failed", err); }
    finally { setGenerating(false); }
  };
  /* =========================================
     LOAD STUDENTS
  ========================================= */

  useEffect(() => {
    const loadStudents = async () => {
      if (!selectedClass) {
        setStudents([]);
        setSelectedStudent("");
        return;
      }

      try {
        setSelectedStudent("");
        setLoadingStudents(true);

        const res = await api.get(`/students/class/${selectedClass}`);

        const studentData =
          res?.data?.data ||
          res?.data?.students ||
          res?.data ||
          [];

        const loadedStudents = Array.isArray(studentData) ? studentData : [];
        setStudents(loadedStudents);
        if (fixedSampleStudentId) {
          const fixedStudent = loadedStudents.find((student: Student) => String(student._id) === fixedSampleStudentId);
          setSelectedStudent(fixedStudent ? fixedSampleStudentId : "");
        }
      } catch (err) {
        console.error("Failed loading students", err);
        setStudents([]);
      } finally {
        setLoadingStudents(false);
      }
    };

    loadStudents();
  }, [selectedClass, fixedSampleStudentId]);

  /* =========================================
     FILTER STUDENTS
  ========================================= */

  const filteredStudents = useMemo(() => {
    if (!search.trim()) return students;

    return students.filter((s) => {
      const fullName = [s.firstName, s.middleName, s.lastName].filter(Boolean).join(" ").toLowerCase();

      return (
        fullName.includes(search.toLowerCase()) ||
        s.admissionNumber?.toLowerCase().includes(search.toLowerCase())
      );
    });
  }, [students, search]);

  /* =========================================
     GENERATE REPORT
  ========================================= */

  const handleGenerate = async () => {
    if (generating || loading || classLoading || bundleLoading) return;
    if (!selectedSession || !selectedTerm) return;

    try {
      setGenerating(true);

      const baseParams: ReportCardFilter = {
        sessionId: selectedSession,
        termId: selectedTerm,
        classId: selectedClass,
        studentId: selectedStudent,
      };

      if (viewMode === "student") {
        if (!selectedStudent) return;
        await fetchStudentReportCard(selectedStudent, baseParams);
      }

      if (viewMode === "class") {
        if (!selectedClass) return;
        await fetchClassReport({
          sessionId: selectedSession,
          termId: selectedTerm,
          classId: selectedClass,
        });
      }

      if (viewMode === "bundle") {
        if (!selectedClass) return;
        await fetchClassReportCardsBundle({
          sessionId: selectedSession,
          termId: selectedTerm,
          classId: selectedClass,
        });
      }
    } catch (err) {
      console.error("Generate report failed", err);
    } finally {
      setGenerating(false);
    }
  };

  /* =========================================
     NAVIGATION
  ========================================= */

  const openStudent = (id: string) => {
    router.push(
      `/school-admin/results/report-cards/${id}?sessionId=${selectedSession}&termId=${selectedTerm}`
    );
  };

  const openClass = () => {
    router.push(
      `/school-admin/results/class-reports?classId=${selectedClass}&sessionId=${selectedSession}&termId=${selectedTerm}`
    );
  };

  const openBundle = () => {
    router.push(
      `/school-admin/results/report-cards/bundle?classId=${selectedClass}&sessionId=${selectedSession}&termId=${selectedTerm}`
    );
  };

  /* =========================================
     DATA
  ========================================= */

  const studentReport = reportCard;
  const classReportData = classReport;
  const bundleData = reportBundle;

  /* =========================================
     UI
  ========================================= */

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div>
        <h1 className="text-2xl font-bold text-white">
          Report Card Dashboard
        </h1>
        <p className="text-slate-400">
          Generate student, class and bundle report cards
        </p>
      </div>

      {/* FILTERS */}
      <div id="report-card-generator" className="grid grid-cols-1 gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4 md:grid-cols-5">
        <select value={selectedSession} onChange={(e) => setSelectedSession(e.target.value)}>
          <option value="">Select Session</option>
          {sessions.map((s) => (
            <option key={s._id} value={s._id}>{s.name}</option>
          ))}
        </select>

        <select value={selectedTerm} onChange={(e) => setSelectedTerm(e.target.value)}>
          <option value="">Select Term</option>
          {terms.map((t) => (
            <option key={t._id} value={t._id}>{t.name}</option>
          ))}
        </select>

        <select value={selectedClass} onChange={(e) => setSelectedClass(e.target.value)} disabled={Boolean(fixedSampleClassId)}>
          <option value="">Select Class</option>
          {classes.map((c) => (
            <option key={c._id} value={c._id}>{c.name}</option>
          ))}
        </select>

        <select value={fixedSampleStudentId || selectedStudent} onChange={(e) => setSelectedStudent(e.target.value)} disabled={!selectedClass || loadingStudents || sampleLookupLoading || (billingMode === "report_card_termly" && Boolean(fixedSampleStudentId))}>
          <option value="">{sampleLookupLoading || loadingStudents ? "Loading the fixed sample student…" : fixedSampleStudentId ? "Fixed admin sample student" : "Select Student (sample)"}</option>
          {filteredStudents.map((student) => <option key={student._id} value={student._id}>{[student.firstName, student.middleName, student.lastName].filter(Boolean).join(" ")} · {student.admissionNumber}</option>)}
        </select>

        <select
          value={viewMode}
          onChange={(e) =>
            setViewMode(e.target.value as "student" | "class" | "bundle")
          }
        >
          <option value="student">Generate Student Report Card</option>
          <option value="class">Generate Class Report Sheet</option>
          <option value="bundle">Generate Class Report Card Bundle</option>
        </select>

        <button
          onClick={viewMode === "bundle" ? openBundle : billingMode === "report_card_termly" && viewMode === "student" ? handleGenerateSample : handleGenerate}
          disabled={
            generating ||
            loading ||
            classLoading ||
            bundleLoading ||
            !selectedSession ||
            !selectedTerm ||
            (viewMode === "student" && !selectedStudent) ||
            ((viewMode === "class" || viewMode === "bundle") && !selectedClass)
          }
          className="flex items-center gap-2 rounded-xl bg-cyan-500 px-3 py-2 text-black"
        >
          {generating ? <Loader2 className="animate-spin" /> : <FileText />}
          {viewMode === "bundle" ? "Continue to Class Bundle" : viewMode === "student" ? "Generate Student Report" : "Generate Class Report"}
        </button>
      </div>

      {/* STUDENT */}
      {studentReport && viewMode === "student" && (
        <div className="rounded-2xl border p-4">
          <h2>Student Preview</h2>
          <p>
            {[studentReport.student.firstName, studentReport.student.middleName, studentReport.student.lastName].filter(Boolean).join(" ")}
          </p>
          <button onClick={() => openStudent(studentReport.student._id)}>
            Open Full Report
          </button>
        </div>
      )}

      {/* CLASS */}
      {/* CLASS */}
{classReportData && viewMode === "class" && (
  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
    <h2 className="mb-3 font-semibold text-white">
      Class Report Preview
    </h2>

    <p className="text-slate-300">
      Class:
      <span className="ml-2 text-white">
        {classReportData.class?.name}
      </span>
    </p>

    <p className="text-slate-300">
      Total Students:
      <span className="ml-2 text-cyan-400">
        {classReportData.totalStudents}
      </span>
    </p>

    <p className="text-slate-300">
      Generated Reports:
      <span className="ml-2 text-cyan-400">
        {classReportData.reports?.length || 0}
      </span>
    </p>

    <div className="mt-4 space-y-1">
      {[...(classReportData.reports || [])]
        .sort((a: any, b: any) => {
          const rawA = a.reportCard?.summary?.totalScore ?? a.summary?.totalScore;
          const rawB = b.reportCard?.summary?.totalScore ?? b.summary?.totalScore;
          const scoreA = Number(rawA);
          const scoreB = Number(rawB);
          const countA = a.reportCard?.summary?.subjectsCount ?? a.summary?.subjectsCount ?? 0;
          const countB = b.reportCard?.summary?.subjectsCount ?? b.summary?.subjectsCount ?? 0;
          const validA = rawA !== null && rawA !== undefined && Number.isFinite(scoreA) && countA > 0;
          const validB = rawB !== null && rawB !== undefined && Number.isFinite(scoreB) && countB > 0;
          if (validA && !validB) return -1;
          if (!validA && validB) return 1;
          if (validA && validB && scoreA !== scoreB) return scoreB - scoreA;
          const nameA = `${a.reportCard?.student?.lastName || a.student?.lastName || ""} ${a.reportCard?.student?.firstName || a.student?.firstName || ""}`.trim();
          const nameB = `${b.reportCard?.student?.lastName || b.student?.lastName || ""} ${b.reportCard?.student?.firstName || b.student?.firstName || ""}`.trim();
          return nameA.localeCompare(nameB);
        })
        .slice(0, 5)
        .map((item: any) => (
          <div
            key={item.reportCard.student._id}
            className="text-sm text-slate-300"
          >
            •{" "}
            {[item.reportCard.student.firstName, item.reportCard.student.middleName, item.reportCard.student.lastName].filter(Boolean).join(" ")}
            {" — "}
            {item.reportCard.summary.positionLabel}
          </div>
        ))}
    </div>

    <button
      onClick={openClass}
      className="mt-4 rounded-lg bg-cyan-500 px-4 py-2 text-black"
    >
      Open Class Report
    </button>
  </div>
)}
      {/* BUNDLE */}
       {bundleData && viewMode === "bundle" && (
  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
    <h2 className="mb-3 font-semibold text-white">
      Report Card Bundle
    </h2>

    <p className="text-slate-300">
      Class:
      <span className="ml-2 text-white">
        {bundleData.class?.name}
      </span>
    </p>

    <p className="text-slate-300">
      Total Students:
      <span className="ml-2 text-cyan-400">
        {bundleData.totalStudents}
      </span>
    </p>

    <p className="text-slate-300">
      Generated Reports:
      <span className="ml-2 text-cyan-400">
        {bundleData.reports?.length || 0}
      </span>
    </p>

    <div className="mt-4 space-y-1">
      {[...(bundleData.reports || [])]
        .sort((a: any, b: any) => {
          const rawA = a.reportCard?.summary?.totalScore ?? a.summary?.totalScore;
          const rawB = b.reportCard?.summary?.totalScore ?? b.summary?.totalScore;
          const scoreA = Number(rawA);
          const scoreB = Number(rawB);
          const validA = rawA !== null && rawA !== undefined && Number.isFinite(scoreA);
          const validB = rawB !== null && rawB !== undefined && Number.isFinite(scoreB);
          if (validA && !validB) return -1;
          if (!validA && validB) return 1;
          if (validA && validB && scoreA !== scoreB) return scoreB - scoreA;
          const nameA = `${a.reportCard?.student?.lastName || a.student?.lastName || ""} ${a.reportCard?.student?.firstName || a.student?.firstName || ""}`.trim();
          const nameB = `${b.reportCard?.student?.lastName || b.student?.lastName || ""} ${b.student?.firstName || b.student?.firstName || ""}`.trim();
          return nameA.localeCompare(nameB);
        })
        .slice(0, 5)
        .map((item: any) => (
          <div
            key={item.reportCard.student._id}
            className="text-sm text-slate-300"
          >
            •{" "}
            {[item.reportCard.student.firstName, item.reportCard.student.middleName, item.reportCard.student.lastName].filter(Boolean).join(" ")}
            {" ("}
            {item.reportCard.summary.positionLabel}
            {")"}
          </div>
        ))}
    </div>

    <button
      onClick={openBundle}
      className="mt-4 rounded-lg bg-cyan-500 px-4 py-2 text-black"
    >
      Open Bundle Viewer
    </button>
  </div>
)}
      {/* ERROR */}
      {error && (
        <div className="rounded-xl border border-red-500 bg-red-500/10 p-3 text-red-400">
          {error}
        </div>
      )}
    </div>
  );
}
