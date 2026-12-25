"use client";

import { useEffect, useState } from "react";
import axios from "axios";
type EduTrackBillingCycle = "termly" | "annually";

const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || "https://edutrack-dpui.onrender.com/api",
  withCredentials: true,
});

type CurrentBilling = {
  plan?: string;
  billingCycle?: string;
  subscriptionStatus?: string;
  subscriptionExpiresAt?: string | null;
  pricingQuotes?: Partial<Record<EduTrackBillingCycle, { supported: boolean; amount?: number; customPricingRequired?: boolean; reason?: string }>>;
  studentPlan?: { studentCount?: number };
};

export default function SubscriptionPage() {
  const [billing, setBilling] = useState<CurrentBilling | null>(null);
  const [cycle, setCycle] = useState<EduTrackBillingCycle>("termly");
  const [loading, setLoading] = useState(false);
  const [loadingBilling, setLoadingBilling] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const response = await api.get("/billing/current");
        const data = response.data?.data as CurrentBilling | undefined;
        if (!mounted || !data) return;
        setBilling(data);
        if (data.billingCycle === "annually" || data.billingCycle === "termly") {
          setCycle(data.billingCycle as EduTrackBillingCycle);
        } else {
          setCycle("termly");
        }
      } catch (err: any) {
        if (mounted) setError(err?.response?.data?.message || "Could not load school billing details.");
      } finally {
        if (mounted) setLoadingBilling(false);
      }
    }
    void load();
    return () => { mounted = false; };
  }, []);

  const studentCount = Number(billing?.studentPlan?.studentCount || 0);
  const quote = billing?.pricingQuotes?.[cycle];
  const amount = quote?.supported && typeof quote.amount === "number" ? quote.amount : null;

  async function checkout() {
    if (loading || loadingBilling || amount == null) return;
    try {
      setLoading(true);
      setError("");
      const callbackUrl = `${window.location.origin}/payment/success?type=subscription`;
      const response = await api.post("/billing/paystack/initialize", {
        plan: billing?.plan || "starter",
        billingCycle: cycle,
        callbackUrl,
      });
      const url = response.data?.data?.authorizationUrl;
      if (!url) throw new Error("Payment URL was not returned by EduTrack.");
      window.location.assign(url);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || "Unable to start subscription checkout.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <div className="mx-auto max-w-3xl p-6">
        <h1 className="text-3xl font-bold">Subscription Center</h1>
        <p className="mt-2 text-slate-400">Your school subscription is priced by active student enrolment.</p>
        {error && <div role="alert" className="mt-5 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-red-200">{error}</div>}

        <section className="mt-8 rounded-3xl border border-slate-800 bg-slate-900 p-6">
          <p className="text-sm text-slate-400">Active students counted</p>
          <p className="mt-1 text-3xl font-bold">{loadingBilling ? "…" : studentCount.toLocaleString("en-NG")}</p>
          {billing && <p className="mt-2 text-sm text-slate-400">Current status: <span className="capitalize">{billing.subscriptionStatus || "unknown"}</span></p>}

          <div className="mt-6 grid grid-cols-2 gap-3" aria-label="Billing period">
            {(["termly", "annually"] as const).map((item) => (
              <button key={item} type="button" onClick={() => setCycle(item)} aria-pressed={cycle === item}
                className={`rounded-xl border px-3 py-4 text-sm font-semibold ${cycle === item ? "border-cyan-400 bg-cyan-400 text-slate-950" : "border-slate-700 bg-slate-950 text-slate-300"}`}>
                {item === "termly" ? "Per Term" : "Full Session"}
                {item === "annually" ? <span className="block text-xs">3 terms · Save 10%</span> : null}
              </button>
            ))}
          </div>

          <div className="mt-8 border-t border-slate-800 pt-6">
            <p className="text-sm text-slate-400">Amount due</p>
            {amount == null
              ? <p className="mt-2 text-lg font-semibold text-amber-300">{studentCount > 2000 ? "Custom pricing required. Contact EduTrack." : "Student enrolment count is unavailable. Please contact your school administrator."}</p>
              : <p className="mt-2 text-4xl font-bold text-cyan-400">₦{amount.toLocaleString("en-NG")} <span className="text-sm font-medium text-slate-400">/ {cycle === "termly" ? "term" : "session"}</span></p>}
          </div>

          <button onClick={checkout} disabled={loading || loadingBilling || amount == null}
            className="mt-8 w-full rounded-2xl bg-cyan-400 px-5 py-4 font-semibold text-black disabled:opacity-50">
            {loading ? "Redirecting…" : loadingBilling ? "Loading…" : "Continue to Paystack"}
          </button>
          <p className="mt-4 text-xs text-center text-slate-500">Full Session covers three academic terms and includes a 10% discount. The backend recalculates the amount. Subscription activation happens only after Paystack verification. This is separate from student school-fee payments.</p>
        </section>
      </div>
    </div>
  );
}
