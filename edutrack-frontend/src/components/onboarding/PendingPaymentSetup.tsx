"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Circle, CreditCard, Loader2, RefreshCw } from "lucide-react";
import api from "../../lib/axios";

type Step = {
  id: string;
  title: string;
  description: string;
  href: string;
  complete: boolean;
};

function extractCount(payload: any, keys: string[]): number {
  if (Array.isArray(payload)) return payload.length;
  if (!payload || typeof payload !== "object") return 0;

  for (const key of ["total", "count", "totalCount"]) {
    if (Number.isFinite(Number(payload[key]))) return Number(payload[key]);
  }

  for (const key of keys) {
    if (Array.isArray(payload[key])) return payload[key].length;
  }

  for (const key of ["data", "result", "items"]) {
    if (payload[key] && payload[key] !== payload) {
      const count = extractCount(payload[key], keys);
      if (count > 0) return count;
    }
  }

  return 0;
}

function unwrap(response: any) {
  return response?.data?.data ?? response?.data ?? null;
}

export default function PendingPaymentSetup() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [counts, setCounts] = useState({
    profile: false,
    sessions: 0,
    terms: 0,
    classes: 0,
    subjects: 0,
    students: 0,
    teachers: 0,
  });

  const loadProgress = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    const requests = await Promise.allSettled([
      api.get("/settings/school-profile"),
      api.get("/sessions"),
      api.get("/terms"),
      api.get("/classes"),
      api.get("/subjects"),
      api.get("/students"),
      api.get("/teachers"),
    ]);

    const value = (index: number) =>
      requests[index].status === "fulfilled"
        ? unwrap(requests[index].value)
        : null;

    const profile = value(0)?.profile;
    setCounts({
      profile: Boolean(profile && typeof profile === "object"),
      sessions: extractCount(value(1), ["sessions"]),
      terms: extractCount(value(2), ["terms"]),
      classes: extractCount(value(3), ["classes"]),
      subjects: extractCount(value(4), ["subjects"]),
      students: extractCount(value(5), ["students"]),
      teachers: extractCount(value(6), ["teachers"]),
    });

    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    void loadProgress();
  }, [loadProgress]);

  const steps: Step[] = useMemo(() => [
    {
      id: "profile",
      title: "Confirm your school profile",
      description: "Review the school name, contact details and logo.",
      href: "/school-admin/settings",
      complete: counts.profile,
    },
    {
      id: "academic",
      title: "Set up sessions and terms",
      description: "Choose the current academic session and configure term dates.",
      href: "/school-admin/academic-periods",
      complete: counts.sessions > 0 && counts.terms > 0,
    },
    {
      id: "structure",
      title: "Create classes and subjects",
      description: "Build the academic structure your school uses.",
      href: "/school-admin/classes",
      complete: counts.classes > 0 && counts.subjects > 0,
    },
    {
      id: "people",
      title: "Add students and teachers",
      description: "Import existing records or add them individually.",
      href: "/school-admin/students/import",
      complete: counts.students > 0 && counts.teachers > 0,
    },
  ], [counts]);

  const completed = steps.filter((step) => step.complete).length;
  const percentage = Math.round((completed / steps.length) * 100);

  return (
    <main className="space-y-6">
      <section className="overflow-hidden rounded-3xl border border-cyan-400/25 bg-gradient-to-br from-slate-900 via-slate-900 to-cyan-950 p-5 shadow-xl sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-cyan-300">Welcome to EduTrack</p>
            <h1 className="mt-2 text-2xl font-bold text-white sm:text-3xl">Your school workspace is ready for setup.</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300">
              Complete these preparation steps before subscribing. Your school records and settings stay saved, but attendance, results, fees, report cards, CBT and other operational features remain locked until payment is confirmed.
            </p>
          </div>
          <span className="inline-flex w-fit items-center rounded-full border border-amber-300/30 bg-amber-300/10 px-3 py-1.5 text-xs font-semibold text-amber-200">
            Payment required to activate
          </span>
        </div>

        <div className="mt-6 rounded-2xl border border-white/10 bg-slate-950/45 p-4">
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="font-semibold text-white">School setup progress</span>
            <span className="tabular-nums text-cyan-200">{loading ? "Checking…" : `${completed} of ${steps.length} complete`}</span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-cyan-400 transition-all" style={{ width: `${percentage}%` }} />
          </div>
        </div>

        <div className="mt-5 space-y-3">
          {steps.map((step, index) => (
            <div key={step.id} className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-start gap-3">
                {loading ? <Loader2 className="mt-0.5 animate-spin text-slate-400" size={20} /> : step.complete ? <CheckCircle2 className="mt-0.5 text-emerald-400" size={20} /> : <Circle className="mt-0.5 text-slate-500" size={20} />}
                <div>
                  <p className="font-semibold text-white">{index + 1}. {step.title}</p>
                  <p className="mt-1 text-sm leading-5 text-slate-400">{step.description}</p>
                </div>
              </div>
              <Link href={step.href} className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-cyan-400/30 px-3 py-2 text-sm font-semibold text-cyan-200 hover:bg-cyan-400/10">
                {step.complete ? "Review" : "Start step"} <ArrowRight size={15} />
              </Link>
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-col gap-3 border-t border-white/10 pt-5 sm:flex-row sm:items-center sm:justify-between">
          <button type="button" onClick={() => void loadProgress(true)} disabled={loading || refreshing} className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 px-4 py-3 text-sm font-semibold text-slate-200 hover:bg-white/5 disabled:opacity-50">
            <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} /> Refresh setup progress
          </button>
          <Link href="/school-admin/billing/upgrade" className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-400 px-5 py-3 text-sm font-bold text-slate-950 hover:bg-cyan-300">
            <CreditCard size={17} /> Continue to payment <ArrowRight size={16} />
          </Link>
        </div>
      </section>
      <p className="text-center text-xs leading-5 text-slate-500">
        Need help? Contact EduTrack support and we can guide your school through setup and subscription.
      </p>
    </main>
  );
}
