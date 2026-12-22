"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Check, CheckCircle2, GraduationCap, RefreshCw, School, Users, WalletCards } from "lucide-react";
import api from "../../lib/axios";

type JourneyStep = { id: string; title: string; short: string; href: string; complete: boolean; icon: typeof School };

function extractCount(payload: any, keys: string[]): number {
  if (Array.isArray(payload)) return payload.length;
  if (!payload || typeof payload !== "object") return 0;
  for (const key of ["total", "count", "totalCount"]) if (Number.isFinite(Number(payload[key]))) return Number(payload[key]);
  for (const key of keys) if (Array.isArray(payload[key])) return payload[key].length;
  for (const key of ["data", "result", "items"]) {
    if (payload[key] && payload[key] !== payload) {
      const count = extractCount(payload[key], keys);
      if (count > 0) return count;
    }
  }
  return 0;
}

function unwrap(response: any) { return response?.data?.data ?? response?.data ?? null; }

export default function PendingPaymentSetup() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [counts, setCounts] = useState({ profile: false, sessions: 0, terms: 0, classes: 0, subjects: 0, students: 0, teachers: 0 });

  const loadProgress = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true); else setLoading(true);
    const requests = await Promise.allSettled([
      api.get("/settings/school-profile"), api.get("/sessions"), api.get("/terms"),
      api.get("/classes"), api.get("/subjects"), api.get("/students"), api.get("/teachers"),
    ]);
    const value = (index: number) => requests[index].status === "fulfilled" ? unwrap(requests[index].value) : null;
    const profile = value(0)?.profile;
    setCounts({
      profile: Boolean(profile && typeof profile === "object"),
      sessions: extractCount(value(1), ["sessions"]), terms: extractCount(value(2), ["terms"]),
      classes: extractCount(value(3), ["classes"]), subjects: extractCount(value(4), ["subjects"]),
      students: extractCount(value(5), ["students"]), teachers: extractCount(value(6), ["teachers"]),
    });
    setLoading(false); setRefreshing(false);
  }, []);

  useEffect(() => { void loadProgress(); }, [loadProgress]);

  const steps: JourneyStep[] = useMemo(() => [
    { id: "profile", title: "Make it yours", short: "Confirm your school details and identity.", href: "/school-admin/settings", complete: counts.profile, icon: School },
    { id: "academic", title: "Set your school calendar", short: "Add the academic session and terms.", href: "/school-admin/academic-periods", complete: counts.sessions > 0 && counts.terms > 0, icon: BookOpen },
    { id: "structure", title: "Build your classrooms", short: "Create the classes and subjects you teach.", href: "/school-admin/classes", complete: counts.classes > 0 && counts.subjects > 0, icon: GraduationCap },
    { id: "people", title: "Bring your people in", short: "Add students and teachers, one step at a time.", href: "/school-admin/students/import", complete: counts.students > 0 && counts.teachers > 0, icon: Users },
  ], [counts]);

  const completed = steps.filter((step) => step.complete).length;
  const percentage = Math.round((completed / steps.length) * 100);
  const nextStep = steps.find((step) => !step.complete);

  return (
    <main className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl border border-cyan-300/20 bg-gradient-to-br from-slate-900 via-slate-900 to-cyan-950 p-5 shadow-xl sm:p-8">
        <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-16 h-48 w-48 rounded-full bg-cyan-400/10 blur-3xl" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-cyan-300/10 px-3 py-1 text-xs font-semibold text-cyan-200"><GraduationCap size={14} /> Your school journey</span>
            <h1 className="mt-3 text-2xl font-bold text-white sm:text-3xl">You’re in. Let’s get your school ready.</h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-slate-300">Take it one step at a time. We’ll keep your progress here, so you always know what comes next.</p>
          </div>
          <span className="inline-flex w-fit items-center rounded-full border border-amber-300/25 bg-amber-300/10 px-3 py-1.5 text-xs font-semibold text-amber-200">Awaiting payment</span>
        </div>

        <div className="relative mt-6 rounded-2xl border border-white/10 bg-slate-950/45 p-4">
          <div className="flex items-center justify-between gap-3">
            <div><p className="text-sm font-semibold text-white">Your setup journey</p><p className="mt-1 text-xs text-slate-400">{loading ? "Checking your progress…" : `${completed} of 4 milestones completed`}</p></div>
            <span className="text-xl font-bold tabular-nums text-cyan-200">{loading ? "—" : `${percentage}%`}</span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-cyan-300 transition-all duration-500" style={{ width: `${percentage}%` }} /></div>
        </div>
      </section>

      {!loading && nextStep && (
        <section className="rounded-3xl border border-cyan-300/30 bg-cyan-300/[0.07] p-5 sm:p-6">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-cyan-200">Your next step</p>
          <div className="mt-3 flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-cyan-300/15 text-cyan-200"><nextStep.icon size={23} /></div>
            <div className="min-w-0 flex-1"><h2 className="text-lg font-bold text-white">{nextStep.title}</h2><p className="mt-1 text-sm text-slate-400">{nextStep.short}</p></div>
          </div>
          <Link href={nextStep.href} className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-300 px-5 py-3 font-bold text-slate-950 transition hover:bg-cyan-200 sm:w-auto">Continue this step <ArrowRight size={17} /></Link>
        </section>
      )}

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3"><h2 className="font-semibold text-white">Your four milestones</h2><button type="button" onClick={() => void loadProgress(true)} disabled={loading || refreshing} className="inline-flex items-center gap-2 text-xs font-semibold text-cyan-200 hover:text-white disabled:opacity-50"><RefreshCw size={14} className={refreshing ? "animate-spin" : ""} /> Refresh</button></div>
        <div className="grid gap-3 sm:grid-cols-2">
          {steps.map((step, index) => {
            const Icon = step.icon;
            const isNext = nextStep?.id === step.id;
            return (
              <div key={step.id} className={`rounded-2xl border p-4 transition ${step.complete ? "border-emerald-400/20 bg-emerald-400/[0.04]" : isNext ? "border-cyan-300/30 bg-cyan-300/[0.04]" : "border-white/10 bg-white/[0.025]"}`}>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/5 text-slate-300"><Icon size={20} /></div>
                  {loading ? <span className="text-xs text-slate-500">Checking</span> : step.complete ? <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300"><CheckCircle2 size={15} /> Done</span> : <span className="text-xs text-slate-500">Step {index + 1}</span>}
                </div>
                <h3 className="mt-4 font-semibold text-white">{step.title}</h3>
                <p className="mt-1 text-sm text-slate-400">{step.short}</p>
                <Link href={step.href} className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-cyan-200 hover:text-white">{step.complete ? "Review" : isNext ? "Start here" : "Open"} <ArrowRight size={15} /></Link>
              </div>
            );
          })}
        </div>
      </section>

      <section className="flex flex-col gap-4 rounded-3xl border border-white/10 bg-white/[0.03] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3"><div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-400/10 text-emerald-300"><WalletCards size={21} /></div><div><h2 className="font-semibold text-white">Ready to unlock EduTrack?</h2><p className="mt-1 text-sm text-slate-400">Complete payment when you’re ready to use all school features.</p></div></div>
        <Link href="/school-admin/billing/upgrade" className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-cyan-300 px-5 py-3 text-sm font-bold text-slate-950 hover:bg-cyan-200">View plans & pay <ArrowRight size={16} /></Link>
      </section>
      <p className="text-center text-xs text-slate-500">You’re not on your own. Contact EduTrack support whenever you need a hand.</p>
    </main>
  );
}
