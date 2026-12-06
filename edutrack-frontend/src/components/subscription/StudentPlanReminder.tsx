"use client";

import Link from "next/link";
import { ArrowUpRight, Users } from "lucide-react";

type StudentPlanReminderProps = {
  studentCount?: number;
  currentPlan?: string;
  requiredPlan?: string | null;
  planLimit?: number | null;
};

export default function StudentPlanReminder({
  studentCount = 0,
  currentPlan = "starter",
  requiredPlan,
  planLimit,
}: StudentPlanReminderProps) {
  if (!requiredPlan) return null;

  const planName = (value: string) =>
    value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();

  return (
    <aside
      aria-label="Subscription plan recommendation"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/20 bg-amber-400/[0.06] px-3 py-2.5 text-sm"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-400/10 text-amber-300">
          <Users size={16} />
        </span>
        <p className="min-w-0 text-slate-300">
          <span className="font-semibold text-white">
            {studentCount.toLocaleString("en-NG")} active students.
          </span>{" "}
          Your {planName(currentPlan)} plan
          {planLimit ? ` supports up to ${planLimit.toLocaleString("en-NG")}` : " has a lower student capacity"}.
          {" "}Upgrade to <span className="font-semibold text-amber-200">{planName(requiredPlan)}</span> to match your enrolment.
        </p>
      </div>

      <Link
        href="/school-admin/billing/upgrade"
        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-300/30 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-300/10"
      >
        Review plan <ArrowUpRight size={14} />
      </Link>
    </aside>
  );
}
