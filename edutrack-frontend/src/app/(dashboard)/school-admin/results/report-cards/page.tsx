"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { CheckCircle2, CreditCard, FileText, Loader2, Users } from "lucide-react";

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
  const [search, setSearch] = useState("");

  const [viewMode, setViewMode] = useState<"student" | "class" | "bundle">(
    "student"
  );
  const [billingMode, setBillingMode] = useState("");
  const [reportBillingCycle, setReportBillingCycle] = useState<"termly" | "annually">("termly");
  const [billingSummary, setBillingSummary] = useState<any>(null);
  const [billingStatusLoading, setBillingStatusLoading] = useState(false);
  const [billingStatusError, setBillingStatusError] = useState("");
  const [paymentLoading, setPaymentLoading] = useState(false);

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
    setBillingSummary(null);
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
    if (billingMode !== "report_card_termly" || !selectedSession || (reportBillingCycle === "termly" && !selectedTerm)) { setBillingSummary(null); return; }
    let active = true;
    setBillingStatusLoading(true);
    setBillingStatusError("");
    const quoteRequest = reportBillingCycle === "annually"
      ? api.post("/billing/report-cards/session/quote", { sessionId: selectedSession })
      : api.post("/billing/report-cards/quote", { sessionId: selectedSession, termId: selectedTerm, billingCycle: "termly" });
    quoteRequest
      .then((response) => { if (active) setBillingSummary(response.data?.data ?? response.data); })
      .catch((err) => { if (active) setBillingStatusError(err?.response?.data?.message || err?.message || "Unable to calculate this term report-card fee."); })
      .finally(() => { if (active) setBillingStatusLoading(false); });
    return () => { active = false; };
  }, [billingMode, selectedSession, selectedTerm, reportBillingCycle]);

  const handlePayAndUnlock = async () => {
    if ((reportBillingCycle === "annually" ? !billingSummary?.sessionBillingId : !billingSummary?.billingPeriodId) || paymentLoading) return;
    setPaymentLoading(true);
    setBillingStatusError("");
    try {
      const callback = new URL(window.location.href);
      callback.searchParams.set("reportBillingCycle", reportBillingCycle);
      const response = reportBillingCycle === "annually"
        ? await api.post("/billing/report-cards/session/paystack/initialize", { sessionBillingId: billingSummary.sessionBillingId, callbackUrl: callback.toString() })
        : await api.post("/billing/report-cards/paystack/initialize", { billingPeriodId: billingSummary.billingPeriodId, callbackUrl: callback.toString() });
      const payload = response.data?.data ?? response.data;
      if (!payload?.authorizationUrl || !/^https:\/\/checkout\.paystack\.com\//i.test(payload.authorizationUrl)) throw new Error("Invalid Paystack checkout link.");
      window.location.assign(payload.authorizationUrl);
    } catch (err: any) {
      setBillingStatusError(err?.response?.data?.message || err?.message || "Unable to start payment.");
      setPaymentLoading(false);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const reference = params.get("reference") || params.get("trxref");
    if (!reference || !selectedSession || (params.get("reportBillingCycle") !== "annually" && !selectedTerm)) return;
    const callbackCycle = params.get("reportBillingCycle");
    if (callbackCycle === "annually") setReportBillingCycle("annually");
    let active = true;
    const verifyUrl = callbackCycle === "annually" ? "/billing/report-cards/session/paystack/verify/" : "/billing/report-cards/paystack/verify/";
    api.get(verifyUrl + encodeURIComponent(reference))
      .then(async () => {
        const response = callbackCycle === "annually"
          ? await api.post("/billing/report-cards/session/quote", { sessionId: selectedSession })
          : await api.post("/billing/report-cards/quote", { sessionId: selectedSession, termId: selectedTerm, billingCycle: "termly" });
        if (active) setBillingSummary(response.data?.data ?? response.data);
        window.history.replaceState({}, "", window.location.pathname);
      })
      .catch((err) => { if (active) setBillingStatusError(err?.response?.data?.message || "Payment verification is pending. Refresh to check again."); });
    return () => { active = false; };
  }, [selectedSession, selectedTerm, reportBillingCycle]);

  const handleGenerateSample = async () => {
    if (!selectedSession || !selectedTerm || !selectedStudent || generating) return;
    setGenerating(true);
    try {
      await fetchStudentReportCard(selectedStudent, { sessionId: selectedSession, termId: selectedTerm, classId: selectedClass, studentId: selectedStudent });
      router.push("/school-admin/results/report-cards/" + selectedStudent + "?sessionId=" + selectedSession + "&termId=" + selectedTerm);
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

        setStudents(Array.isArray(studentData) ? studentData : []);
      } catch (err) {
        console.error("Failed loading students", err);
        setStudents([]);
      } finally {
        setLoadingStudents(false);
      }
    };

    loadStudents();
  }, [selectedClass]);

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

      {billingMode === "report_card_termly" && (
        <section className="rounded-2xl border border-cyan-400/30 bg-slate-950/70 p-4 text-white shadow-lg">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><p className="text-xs font-bold uppercase tracking-widest text-cyan-300">Term report-card access</p><h2 className="mt-1 text-xl font-bold">Your school billing summary</h2><p className="mt-1 text-sm text-slate-300">Active enrolment is checked against the student capacity covered by your verified payment.</p>
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button type="button" onClick={() => setReportBillingCycle("termly")} aria-pressed={reportBillingCycle === "termly"} className={`rounded-xl border-2 p-4 text-left transition ${reportBillingCycle === "termly" ? "border-cyan-300 bg-cyan-300/10 ring-2 ring-cyan-300/20" : "border-white/15 bg-white/[0.03] hover:border-cyan-300/50"}`}>
                  <span className="block text-xs font-extrabold tracking-wider text-cyan-200">OPTION 1</span>
                  <span className="mt-1 block text-lg font-extrabold text-white">Pay Per Term</span>
                  <span className="mt-1 block text-sm text-slate-300">Pay for one term at a time. Renew when the next term is due.</span>
                  <span className="mt-2 block text-xs font-semibold text-cyan-200">Flexible · No full-session upfront payment</span>
                </button>
                <button type="button" onClick={() => setReportBillingCycle("annually")} aria-pressed={reportBillingCycle === "annually"} className={`rounded-xl border-2 p-4 text-left transition ${reportBillingCycle === "annually" ? "border-emerald-300 bg-emerald-300/10 ring-2 ring-emerald-300/20" : "border-white/15 bg-white/[0.03] hover:border-emerald-300/50"}`}>
                  <span className="flex items-center justify-between gap-2 text-xs font-extrabold tracking-wider text-emerald-200"><span>OPTION 2</span><span className="rounded-full bg-emerald-300/15 px-2 py-1">SAVE 10%</span></span>
                  <span className="mt-1 block text-lg font-extrabold text-white">Pay Full Session</span>
                  <span className="mt-1 block text-sm text-slate-300">One payment covers First, Second and Third Term.</span>
                  <span className="mt-2 block text-xs font-semibold text-emerald-200">Pay once · All three terms covered</span>
                </button>
              </div>
              {reportBillingCycle === "annually" && <p className="mt-3 rounded-lg bg-emerald-300/10 p-3 text-sm text-emerald-100">Your full-session payment covers all three terms and saves 10% compared with paying for each term separately. Any enrolment increase is recalculated only for terms that have not ended.</p>}</div>
            {billingSummary && <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold">{billingSummary.status === "paid" || billingSummary.status === "waived" ? reportBillingCycle === "annually" ? "PAID · ALL 3 TERMS UNLOCKED" : "PAID · FULL TERM UNLOCKED" : billingSummary.status === "awaiting_payment" ? "AWAITING PAYMENT" : "PAYMENT REQUIRED"}</span>}
          </div>
          {billingStatusLoading ? <p className="mt-4 text-sm text-slate-300">Checking payment and counting active students…</p> : billingSummary ? (
            <>
              <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3">
                <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3"><p className="text-xs text-slate-400">Active students</p><p className="mt-1 flex items-center gap-2 text-2xl font-bold"><Users className="h-5 w-5 text-cyan-300" />{Number(billingSummary.studentCount || 0).toLocaleString("en-NG")}</p></div>
                <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3"><p className="text-xs text-slate-400">{billingSummary.isEnrolmentTopUp ? "Additional amount due" : reportBillingCycle === "annually" ? "Full-session price (all 3 terms)" : "Price for this term"}</p><p className="mt-1 text-2xl font-bold">{new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 }).format(Number(billingSummary.amount || 0))}</p>{billingSummary.isEnrolmentTopUp && <p className="mt-1 text-xs text-amber-300">Previous payment: {new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 }).format(Number(billingSummary.previousPaidAmount || 0))}. New tier total: {new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 }).format(Number(billingSummary.targetTotalAmount || 0))}.</p>}</div>
                <div className="col-span-2 rounded-xl border border-white/10 bg-white/[0.04] p-3 md:col-span-1"><p className="text-xs text-slate-400">Academic period</p><p className="mt-1 font-semibold">{sessions.find((item) => item._id === selectedSession)?.name} · {reportBillingCycle === "annually" ? "First · Second · Third Term" : terms.find((item) => item._id === selectedTerm)?.name}</p></div>
              </div>
              {["paid", "waived"].includes(billingSummary.status) ? <p className="mt-4 flex items-center gap-2 text-sm font-semibold text-emerald-300"><CheckCircle2 className="h-5 w-5" /> {reportBillingCycle === "annually" ? "Full-session payment confirmed. All three terms are unlocked." : "Payment confirmed. Full term report-card generation is unlocked."}</p> : <div className="mt-4 flex flex-col gap-3 sm:flex-row"><button type="button" onClick={handlePayAndUnlock} disabled={paymentLoading || !(reportBillingCycle === "annually" ? billingSummary.sessionBillingId : billingSummary.billingPeriodId)} className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-cyan-400 px-4 py-3 font-bold text-slate-950 disabled:opacity-60">{paymentLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : <CreditCard className="h-5 w-5" />}{paymentLoading ? "Connecting to Paystack…" : reportBillingCycle === "annually" ? "Pay Full Session and Unlock All Terms" : "Pay and Unlock Full Term Reports"}</button><button type="button" onClick={() => { document.getElementById("report-card-generator")?.scrollIntoView({ behavior: "smooth", block: "center" }); setViewMode("student"); }} className="rounded-xl border border-cyan-300/40 px-4 py-3 font-semibold text-cyan-100">Choose Student for Free Sample</button></div>}
            </>
          ) : <p className="mt-3 text-sm text-rose-300">{billingStatusError || "Select an academic session and term to calculate the report-card fee."}</p>}
          {billingStatusError && billingSummary && <p role="alert" className="mt-3 text-sm text-rose-300">{billingStatusError}</p>}
        </section>
      )}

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

        <select value={selectedClass} onChange={(e) => setSelectedClass(e.target.value)}>
          <option value="">Select Class</option>
          {classes.map((c) => (
            <option key={c._id} value={c._id}>{c.name}</option>
          ))}
        </select>

        <select value={selectedStudent} onChange={(e) => setSelectedStudent(e.target.value)} disabled={!selectedClass || loadingStudents}>
          <option value="">{loadingStudents ? "Loading students…" : "Select Student (sample)"}</option>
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
          onClick={viewMode === "bundle" && billingMode === "report_card_termly" && !["paid", "waived"].includes(billingSummary?.status || "") ? handlePayAndUnlock : billingMode === "report_card_termly" && viewMode === "student" && !["paid", "waived"].includes(billingSummary?.status || "") ? handleGenerateSample : handleGenerate}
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
          {generating || paymentLoading ? <Loader2 className="animate-spin" /> : viewMode === "bundle" && billingMode === "report_card_termly" && !["paid", "waived"].includes(billingSummary?.status || "") ? <CreditCard /> : <FileText />}
          {paymentLoading ? "Opening secure payment…" : viewMode === "bundle" && billingMode === "report_card_termly" && !["paid", "waived"].includes(billingSummary?.status || "") ? "Calculate Fee & Pay to Unlock Bundle" : viewMode === "bundle" ? "Generate Full Bundle" : viewMode === "student" ? "Generate Student Report" : "Generate Class Report"}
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
