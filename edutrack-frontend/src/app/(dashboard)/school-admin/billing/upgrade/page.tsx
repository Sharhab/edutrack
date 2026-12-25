"use client";

import { useEffect, useState } from "react";
import api from "../../../../../lib/axios";
type EduTrackBillingCycle = "termly" | "annually";

type CurrentBilling = {
  plan?: string;
  billingCycle?: string;
  subscriptionStatus?: string;
  subscriptionExpiresAt?: string | null;
  trialEndsAt?: string | null;
  isActive?: boolean;
  isTrial?: boolean;
  pricingQuotes?: Partial<Record<EduTrackBillingCycle, { supported: boolean; amount?: number; customPricingRequired?: boolean; reason?: string }>>;
  studentPlan?: { studentCount?: number };
};

export default function UpgradePage() {
  const [currentBilling, setCurrentBilling] = useState<CurrentBilling | null>(null);
  const [cycle, setCycle] = useState<EduTrackBillingCycle>("termly");
  const [loadingBilling, setLoadingBilling] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const response = await api.get("/billing/current");
        const data = response.data?.data as CurrentBilling | undefined;
        if (!mounted || !data) return;
        setCurrentBilling(data);
        if (data.billingCycle === "annually" || data.billingCycle === "termly") {
          setCycle(data.billingCycle as EduTrackBillingCycle);
        } else {
          setCycle("termly");
        }
      } catch (err: any) {
        if (mounted) setError(err?.response?.data?.message || "Could not load your current billing information.");
      } finally {
        if (mounted) setLoadingBilling(false);
      }
    }
    void load();
    return () => { mounted = false; };
  }, []);

  const studentCount = Number(currentBilling?.studentPlan?.studentCount || 0);
  const quote = currentBilling?.pricingQuotes?.[cycle];
  const amount = quote?.supported && typeof quote.amount === "number" ? quote.amount : null;

  async function startCheckout() {
    if (loading || loadingBilling || amount == null) return;
    try {
      setLoading(true);
      setError("");
      const callbackUrl = `${window.location.origin}/payment/success?type=subscription`;
      const response = await api.post("/billing/paystack/initialize", {
        // Plan is retained only as legacy subscription metadata. Price is
        // calculated from the school's active enrolment on the backend.
        plan: currentBilling?.plan || "starter",
        billingCycle: cycle,
        callbackUrl,
      });
      const checkoutUrl = response.data?.data?.authorizationUrl;
      if (!checkoutUrl) throw new Error("The server did not return a Paystack checkout URL.");
      window.location.assign(checkoutUrl);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || "Could not initialize subscription payment.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <header className="mb-8">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-cyan-400">EduTrack Billing</p>
          <h1 className="mt-3 text-3xl font-bold sm:text-4xl">School subscription</h1>
          <p className="mt-3 text-slate-400">Choose to pay once per academic term or once for the full academic session. Pricing is based on your active student enrolment.</p>
        </header>

        {error && <div role="alert" className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-red-200">{error}</div>}

        {currentBilling && (
          <section className="mb-6 rounded-2xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-sm text-slate-400">Current subscription</p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <span className="text-xl font-bold capitalize">{currentBilling.plan || "School subscription"}</span>
              <span className="rounded-full bg-slate-800 px-3 py-1 text-sm capitalize">{currentBilling.subscriptionStatus || "unknown"}</span>
              {currentBilling.subscriptionExpiresAt && <span className="text-sm text-slate-400">Expires {new Date(currentBilling.subscriptionExpiresAt).toLocaleDateString()}</span>}
            </div>
          </section>
        )}

        <section className="rounded-3xl border border-slate-800 bg-slate-900 p-6 sm:p-8">
          <p className="text-sm text-slate-400">Active students counted</p>
          <p className="mt-1 text-3xl font-bold">{loadingBilling ? "…" : studentCount.toLocaleString("en-NG")}</p>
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
            <p className="text-sm text-slate-400">Subscription total</p>
            {amount == null ? (
              <p className="mt-2 text-lg font-semibold text-amber-300">{studentCount > 2000 ? "Custom pricing required for more than 2,000 students. Contact EduTrack." : "A valid student count is not available. Please update your school enrolment count."}</p>
            ) : (
              <p className="mt-2 text-4xl font-bold text-cyan-400">₦{amount.toLocaleString("en-NG")} <span className="text-sm font-medium text-slate-400">/ {cycle === "termly" ? "term" : "session"}</span></p>
            )}
          </div>

          <button type="button" onClick={startCheckout} disabled={loading || loadingBilling || amount == null}
            className="mt-8 w-full rounded-2xl bg-cyan-400 px-6 py-4 font-bold text-slate-950 disabled:cursor-not-allowed disabled:opacity-50">
            {loading ? "Opening secure checkout…" : loadingBilling ? "Loading billing…" : "Continue to Paystack"}
          </button>
          <p className="mt-4 text-center text-xs text-slate-500">Full Session covers three academic terms and includes a 10% discount. EduTrack recalculates the amount on the server; access is updated only after Paystack payment verification.</p>
          <p className="mt-2 text-center text-xs text-slate-500">This subscription is separate from student school-fee payments.</p>
        </section>
      </div>
    </main>
  );
}
