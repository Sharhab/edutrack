"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, CheckCircle2, GraduationCap, RefreshCw, School, Users, FileSpreadsheet, Sparkles } from "lucide-react";
import api from "../../../../lib/axios";
import { useTenant } from "../../../../components/tenant/TenantProvider";

type Progress = { sessions: number; terms: number; classes: number; students: number };
function unwrap(response: any) { return response?.data?.data ?? response?.data ?? null; }
function count(payload: any, keys: string[]): number {
  if (Array.isArray(payload)) return payload.length;
  if (!payload || typeof payload !== "object") return 0;
  for (const key of ["total", "count", "totalCount"]) { const value = Number(payload[key]); if (Number.isFinite(value) && value >= 0) return value; }
  for (const key of keys) if (Array.isArray(payload[key])) return payload[key].length;
  for (const key of ["data", "result", "items"]) if (payload[key] && payload[key] !== payload) { const result = count(payload[key], keys); if (result > 0) return result; }
  return 0;
}
export default function SchoolSetupJourneyPage() {
  const { tenant } = useTenant();
  const isExpiredSchool =
    tenant?.billing?.status === "expired" ||
    tenant?.subscriptionStatus === "expired";
  const [progress, setProgress] = useState<Progress>({ sessions: 0, terms: 0, classes: 0, students: 0 });
  const [loading, setLoading] = useState(true); const [refreshing, setRefreshing] = useState(false); const [error, setError] = useState("");
  const loadProgress = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true); else setLoading(true); setError("");
    const results = await Promise.allSettled([api.get("/sessions"), api.get("/terms"), api.get("/classes"), api.get("/students")]);
    const value = (index: number) => results[index].status === "fulfilled" ? unwrap(results[index].value) : null;
    setProgress({ sessions: count(value(0), ["sessions"]), terms: count(value(1), ["terms"]), classes: count(value(2), ["classes"]), students: count(value(3), ["students"]) });
    if (results.some((result) => result.status === "rejected")) setError("Some setup information could not be loaded. Refresh to try again.");
    setLoading(false); setRefreshing(false);
  }, []);
  useEffect(() => { void loadProgress(); }, [loadProgress]);
  const academicDone = progress.sessions > 0 && progress.terms > 0; const classesDone = progress.classes > 0; const studentsDone = progress.students > 0;
  const steps = useMemo(() => [
    { title: "Set your academic calendar", detail: "Create the academic session and at least one term.", href: "/school-admin/academic-periods", done: academicDone, icon: BookOpen },
    { title: "Create your classes", detail: "Add every class and arm before importing students.", href: "/school-admin/classes", done: classesDone, icon: GraduationCap },
    { title: "Bring in your students", detail: "Upload a register with first, middle and last names plus class. Middle name is optional; EduTrack creates admission numbers for you.", href: "/school-admin/data-import", done: studentsDone, icon: Users },
  ], [academicDone, classesDone, studentsDone]);
  const completed = steps.filter((step) => step.done).length; const next = steps.find((step) => !step.done); const canFinish = academicDone && classesDone && studentsDone;
  return (
    <main className="mx-auto max-w-5xl space-y-6 p-4 text-white md:p-6">
      <section className="relative overflow-hidden rounded-3xl border border-cyan-300/20 bg-gradient-to-br from-slate-900 via-slate-900 to-cyan-950 p-6 shadow-xl sm:p-8">
        <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-16 h-56 w-56 rounded-full bg-cyan-400/10 blur-3xl" />
        <div className="relative"><span className="inline-flex items-center gap-2 rounded-full bg-cyan-300/10 px-3 py-1.5 text-xs font-semibold text-cyan-200"><Sparkles size={14}/> Your school setup guide</span>
          <div className="mt-4 flex items-start gap-3"><div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-cyan-300/10 text-cyan-200"><School size={25}/></div><div><h1 className="text-2xl font-bold sm:text-3xl">Let’s get your school ready.</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">Follow these three steps at your own pace. Your progress is saved in your school records, so you can leave and return whenever you need.</p></div></div>
          <div className="mt-6 rounded-2xl border border-white/10 bg-slate-950/45 p-4"><div className="flex items-center justify-between gap-3"><div><p className="font-semibold">Setup progress</p><p className="mt-1 text-xs text-slate-400">{loading ? "Checking your school…" : completed + " of 3 steps complete"}</p></div><span className="text-xl font-bold tabular-nums text-cyan-200">{loading ? "—" : Math.round(completed / 3 * 100) + "%"}</span></div><div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-cyan-300 transition-all duration-500" style={{ width: (completed / 3 * 100) + "%" }}/></div></div>
        </div>
      </section>
      {isExpiredSchool && (
        <section className="flex flex-col gap-3 rounded-2xl border border-amber-300/30 bg-amber-300/10 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-bold text-amber-100">Your subscription has expired</h2>
            <p className="mt-1 text-sm text-amber-100/80">You do not need to finish these setup steps to review your dashboard or renew. Your school records remain available in read-only mode.</p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Link href="/school-admin" className="inline-flex items-center justify-center rounded-xl border border-amber-100/30 px-4 py-2.5 text-sm font-semibold text-amber-50">Open dashboard</Link>
            <Link href="/school-admin/billing" className="inline-flex items-center justify-center rounded-xl bg-cyan-300 px-4 py-2.5 text-sm font-bold text-slate-950">Renew subscription <ArrowRight size={16} className="ml-2"/></Link>
          </div>
        </section>
      )}
      {error && <div role="alert" className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-sm text-amber-200">{error}</div>}
      <div className="flex items-center justify-between gap-3"><div><h2 className="text-lg font-bold">Your setup steps</h2><p className="mt-1 text-sm text-slate-400">Complete them in order. Students can only be assigned to classes already created in EduTrack.</p></div><button type="button" onClick={() => void loadProgress(true)} disabled={loading || refreshing} className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-cyan-200 disabled:opacity-50"><RefreshCw size={14} className={refreshing ? "animate-spin" : ""}/> Refresh</button></div>
      <section className="grid gap-4">{steps.map((step, index) => { const Icon = step.icon; const locked = index === 2 && !classesDone; const isNext = next?.title === step.title; return (
        <article key={step.title} className={"rounded-2xl border p-5 transition " + (step.done ? "border-emerald-400/25 bg-emerald-400/[0.04]" : isNext ? "border-cyan-300/35 bg-cyan-300/[0.05]" : "border-white/10 bg-white/[0.025]")}>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center"><div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/5 text-cyan-200">{step.done ? <CheckCircle2 size={24} className="text-emerald-300"/> : <Icon size={24}/>}</div>
            <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><span className="text-xs font-bold uppercase tracking-wider text-slate-500">Step {index + 1}</span>{step.done && <span className="rounded-full bg-emerald-400/10 px-2 py-1 text-[11px] font-semibold text-emerald-300">Completed</span>}{locked && <span className="rounded-full bg-amber-400/10 px-2 py-1 text-[11px] font-semibold text-amber-200">Complete classes first</span>}</div><h3 className="mt-1 text-lg font-bold">{step.title}</h3><p className="mt-1 text-sm text-slate-400">{step.detail}</p></div>
            <Link href={step.href} aria-disabled={locked} onClick={(event) => { if (locked) event.preventDefault(); }} className={"inline-flex shrink-0 items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold " + (locked ? "bg-slate-800 text-slate-500" : "bg-cyan-300 text-slate-950 hover:bg-cyan-200")}>{step.done ? "Review" : isNext ? "Start step" : locked ? "Locked" : "Open"} <ArrowRight size={16}/></Link>
          </div>
        </article>); })}</section>
      <section className="rounded-2xl border border-white/10 bg-slate-900/70 p-5 sm:p-6"><div className="flex items-start gap-3"><FileSpreadsheet className="mt-1 shrink-0 text-cyan-200" size={22}/><div><h2 className="font-bold">A simple student list is enough</h2><p className="mt-1 text-sm leading-6 text-slate-400">For a basic import, prepare the name and class columns. Middle name is optional. You do not need to enter admission numbers or dates of birth. EduTrack generates each admission number during import.</p></div></div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{[{ first: "Amina", middle: "Fatima", last: "Yusuf", schoolClass: "Primary 1" }, { first: "Musa", middle: "Ibrahim", last: "Abdullahi", schoolClass: "JSS 1" }, { first: "Zainab", middle: "Maryam", last: "Ibrahim", schoolClass: "Primary 2" }].map((student) => <div key={student.first} className="rounded-xl border border-white/10 bg-slate-950/30 p-4"><p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Student name</p><p className="mt-1 font-semibold">{student.first} {student.middle} {student.last}</p><p className="mt-3 text-xs text-slate-500">Class</p><p className="font-medium">{student.schoolClass}</p></div>)}</div>
        <p className="mt-3 text-xs text-slate-500">Every class name must match a class already created in EduTrack. Import one class at a time or include several classes in the same register.</p>
      </section>
      <section className="flex flex-col gap-4 rounded-2xl border border-cyan-300/20 bg-cyan-300/[0.05] p-5 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="font-bold">{canFinish ? "Your school is ready to go." : "Take your time — you are in control."}</h2><p className="mt-1 text-sm text-slate-400">{canFinish ? "Your academic calendar, classes and students are in place. Open your dashboard to start operating." : "After each class or student import, return here to check progress. Add more classes and import more students whenever you are ready."}</p></div>
        {canFinish ? <Link href="/school-admin" className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-400 px-5 py-3 text-sm font-bold text-slate-950 hover:bg-emerald-300">Go to dashboard <ArrowRight size={17}/></Link> : <span className="text-xs font-semibold text-cyan-200">Next: {next?.title || "Refresh progress"}</span>}</section>
    </main>
  );
}
