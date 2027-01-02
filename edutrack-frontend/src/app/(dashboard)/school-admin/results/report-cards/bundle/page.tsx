
"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { StudentReportCard } from "../../../../../../types/report-card";
import api from "../../../../../../lib/axios";
import { getSchoolProfile } from "../../../../../../lib/settings";
import type { SchoolProfile } from "../../../../../../types/settings";

import ReportCardTemplate from "../../../../../../components/report-cards/ReportCardTemplate";
import DownloadPdfButton from "../../../../../../components/report-cards/DownloadpdfButton";
import PrintButton from "../../../../../../components/report-cards/PrintButton";

/* =========================================
   TYPES
========================================= */

type BundleReportItem =
  | StudentReportCard
  | {
      reportCard?: StudentReportCard;
      error?: boolean;
      message?: string;
    };

type ClassBundle = {
  class: {
    _id: string;
    name: string;
    level?: string;
  };
  totalStudents: number;
  sessionId: string;
  termId: string;
  generatedAt?: string;
  totalClassStudents?: number;
  bundleAccess?: {
    billingEnabled: boolean;
    unlocked: boolean;
    sampleLimit: number;
    sampleUsed: number;
    sampleRemaining: number;
    isSampleBundle: boolean;
    message?: string;
  };
  reports: BundleReportItem[];
};

const isValidObjectId = (id: string | null): boolean =>
  Boolean(id && /^[0-9a-fA-F]{24}$/.test(id));

function getErrorMessage(error: unknown): string {
  if (typeof error === "object" && error !== null) {
    const value = error as {
      message?: string;
      response?: {
        data?: { message?: string };
      };
    };

    return (
      value.response?.data?.message ||
      value.message ||
      "Failed to load report cards."
    );
  }

  return "Failed to load report cards.";
}

/* =========================================
   PAGE
========================================= */

export default function ClassReportBundlePage() {
  const searchParams = useSearchParams();

  const classId = searchParams.get("classId");
  const sessionId = searchParams.get("sessionId");
  const termId = searchParams.get("termId");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bundle, setBundle] = useState<ClassBundle | null>(null);

  const [schoolProfile, setSchoolProfile] =
    useState<SchoolProfile | null>(null);
  const [billingLoading, setBillingLoading] = useState(false);
  const [billingError, setBillingError] = useState<string | null>(null);
  const [paymentTiming, setPaymentTiming] = useState<"pay_now" | "end_of_term">("pay_now");
  const [billingCycle, setBillingCycle] = useState<"termly" | "annually">(() => searchParams.get("reportBillingCycle") === "annually" ? "annually" : "termly");
  const [billingQuote, setBillingQuote] = useState<{
    billingPeriodId?: string;
    sessionBillingId?: string;
    billingCycle?: "termly" | "annually";
    discountPercent?: number;
    alreadyCovered?: boolean;
    topUpRequired?: boolean;
    termsCovered?: number;
    remainingTerms?: number;
    amount: number;
    currency: string;
    status: string;
    invoiceNumber: string;
    studentCount: number;
    paymentTiming?: "pay_now" | "end_of_term";
    dueDate?: string | null;
    isEnrolmentTopUp?: boolean;
    previousPaidAmount?: number;
    targetTotalAmount?: number;
  } | null>(null);

  /* =========================================
     FETCH REPORT BUNDLE
  ========================================== */

  const fetchBundle = useCallback(async () => {
    setLoading(true);
    setError(null);
    setBundle(null);

    try {
      if (!isValidObjectId(classId)) {
        throw new Error("Invalid class ID.");
      }

      if (!isValidObjectId(sessionId)) {
        throw new Error("Invalid session ID.");
      }

      if (!isValidObjectId(termId)) {
        throw new Error("Invalid term ID.");
      }

      const response = await api.get(
        `/report-cards/class/${classId}/bundle`,
        {
          params: {
            sessionId,
            termId,
          },
        }
      );

      // Support either a direct bundle response or { data: bundle }.
      const payload = response.data?.data ?? response.data;

      if (!payload || !Array.isArray(payload.reports)) {
        throw new Error(
          "The server returned an invalid report-card bundle."
        );
      }
console.log(
  "WORKING STUDENT REPORT",
  payload.reports?.find(
    (item: any) =>
      item.reportCard?.student?.admissionNumber === "10101"
  )
);
       
      setBundle(payload as ClassBundle);
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [classId, sessionId, termId]);

  const prepareReportBillingQuote = useCallback(async () => {
    setBillingLoading(true);
    setBillingError(null);
    try {
      if (!isValidObjectId(sessionId) || (billingCycle === "termly" && !isValidObjectId(termId))) {
        throw new Error("Select a valid academic session and term first.");
      }
      const response = billingCycle === "annually"
        ? await api.post("/billing/report-cards/session/quote", { sessionId })
        : await api.post("/billing/report-cards/quote", { sessionId, termId, billingCycle: "termly", paymentTiming });
      const payload = response.data?.data ?? response.data;
      setBillingQuote(payload);
    } catch (err: unknown) {
      setBillingError(getErrorMessage(err));
    } finally {
      setBillingLoading(false);
    }
  }, [sessionId, termId, paymentTiming, billingCycle]);

  const startReportBillingCheckout = useCallback(async () => {
    if (billingCycle === "annually" ? !billingQuote?.sessionBillingId : !billingQuote?.billingPeriodId) return;
    setBillingLoading(true);
    setBillingError(null);
    try {
      const callback = new URL(window.location.href);
      callback.searchParams.set("reportBillingCycle", billingCycle);
      const response = billingCycle === "annually"
        ? await api.post("/billing/report-cards/session/paystack/initialize", { sessionBillingId: billingQuote!.sessionBillingId, callbackUrl: callback.toString() })
        : await api.post("/billing/report-cards/paystack/initialize", { billingPeriodId: billingQuote!.billingPeriodId, callbackUrl: callback.toString() });
      const payload = response.data?.data ?? response.data;
      if (!payload?.authorizationUrl || !/^https:\/\/checkout\.paystack\.com\//i.test(payload.authorizationUrl)) {
        throw new Error("The payment provider returned an invalid checkout link.");
      }
      window.location.assign(payload.authorizationUrl);
    } catch (err: unknown) {
      setBillingError(getErrorMessage(err));
      setBillingLoading(false);
    }
  }, [billingQuote, billingCycle]);

  useEffect(() => {
    const reference = searchParams.get("reference") || searchParams.get("trxref");
    if (!reference) return;
    let active = true;
    void (async () => {
      setBillingLoading(true);
      setBillingError(null);
      try {
        const cycle = searchParams.get("reportBillingCycle");
        if (cycle === "annually") {
          await api.get(`/billing/report-cards/session/paystack/verify/${encodeURIComponent(reference)}`);
        } else {
          await api.get(`/billing/report-cards/paystack/verify/${encodeURIComponent(reference)}`);
        }
        if (active) {
          await fetchBundle();
          setBillingQuote(null);
        }
      } catch (err: unknown) {
        if (active) setBillingError(getErrorMessage(err));
      } finally {
        if (active) setBillingLoading(false);
      }
    })();
    return () => { active = false; };
  }, [searchParams, fetchBundle]);

  /* =========================================
     FETCH SCHOOL PROFILE
  ========================================== */

  const fetchSchoolProfile = useCallback(async () => {
    try {
      const profile = await getSchoolProfile();
      setSchoolProfile(profile);
    } catch (err) {
      // Report cards can still render if branding fails to load.
      console.error("Failed to load school profile:", err);
    }
  }, []);

  /* =========================================
     LOAD DATA
  ========================================== */

  useEffect(() => {
    void fetchBundle();
    void fetchSchoolProfile();
  }, [fetchBundle, fetchSchoolProfile]);

  /* =========================================
     LOADING
  ========================================== */

  if (loading) {
    return (
      <div className="p-6 text-gray-500 animate-pulse">
        Loading report card bundle...
      </div>
    );
  }

  /* =========================================
     ERROR
  ========================================== */

  if (error) {
    return (
      <div
        role="alert"
        className="m-4 rounded-lg border border-red-200 bg-red-50 p-4 text-red-700"
      >
        <p className="font-semibold">
          Unable to load report cards
        </p>

        <p className="mt-1 text-sm">{error}</p>

        <button
          type="button"
          onClick={() => void fetchBundle()}
          className="mt-3 rounded-md border border-red-300 px-4 py-2 text-sm font-medium hover:bg-red-100"
        >
          Try again
        </button>
      </div>
    );
  }

  if (!bundle) {
    return (
      <div className="p-6 text-gray-500">
        No report-card bundle found.
      </div>
    );
  }


const reports = bundle.reports
  .map((item) => {
    // Support the older nested API response.
    if ("reportCard" in item && item.reportCard) {
      return { reportCard: item.reportCard };
    }

    // Support the current backend response, where
    // each successful report is returned directly.
    if ("student" in item && !("error" in item && item.error)) {
      return { reportCard: item as StudentReportCard };
    }

    // Keep failed reports out of the printable bundle.
    return null;
  })
  .filter(
    (
      item
    ): item is { reportCard: StudentReportCard } =>
      item !== null
  )
  // Defensive client-side ordering: keep bundle pages correct even when
  // loaded from an older API response or cached bundle.
  .sort((a, b) => {
    const rawA = a.reportCard.summary?.totalScore;
    const rawB = b.reportCard.summary?.totalScore;
    const scoreA = Number(rawA);
    const scoreB = Number(rawB);
    const validA = rawA !== null && rawA !== undefined && Number.isFinite(scoreA) && (a.reportCard.summary?.subjectsCount ?? 0) > 0;
    const validB = rawB !== null && rawB !== undefined && Number.isFinite(scoreB) && (b.reportCard.summary?.subjectsCount ?? 0) > 0;

    if (validA && !validB) return -1;
    if (!validA && validB) return 1;
    if (validA && validB && scoreA !== scoreB) return scoreB - scoreA;

    const nameA = `${a.reportCard.student?.lastName || ""} ${a.reportCard.student?.firstName || ""}`.trim();
    const nameB = `${b.reportCard.student?.lastName || ""} ${b.reportCard.student?.firstName || ""}`.trim();
    return nameA.localeCompare(nameB);
  });


  /* =========================================
     MAIN UI
  ========================================== */

  return (
    <main className="report-bundle min-h-screen bg-gradient-to-br from-slate-950 via-[#111a30] to-[#17152d] p-4 text-white print:min-h-0 print:bg-white print:p-0 print:text-black">
      <style jsx global>{`
        @page {
          size: A4 portrait;
          margin: 0;
        }

        .report-bundle,
        .report-bundle * {
          box-sizing: border-box;
        }

        .report-bundle-list {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 24px;
        }

        .report-bundle-item {
          width: 100%;
          max-width: 210mm;
          min-width: 0;
          margin-inline: auto;
          background: #fff;
        }

        .report-bundle-item .print-report {
          width: 100%;
          min-width: 0;
          margin-inline: auto;
        }

        @media print {
          html,
          body {
            width: 100% !important;
            min-width: 0 !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #fff !important;
          }

          body {
            overflow: visible !important;
          }

          body * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }

          .report-bundle {
            width: 100% !important;
            min-width: 0 !important;
            min-height: 0 !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #fff !important;
          }

          .report-bundle-toolbar {
            display: none !important;
          }

          .report-bundle-list {
            display: block !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            gap: 0 !important;
          }
          
.report-bundle-item {
  display: block !important;
  width: 210mm !important;
  max-width: 210mm !important;
  height: 297mm !important;
  min-height: 0 !important;
  max-height: 297mm !important;
  margin: 0 !important;
  padding: 0 !important;
  border: 0 !important;
  box-shadow: none !important;
  background: #fff !important;
  overflow: hidden !important;

  break-inside: avoid !important;
  page-break-inside: avoid !important;

  /* Avoid Safari adding an extra blank page */
  break-after: auto !important;
  page-break-after: auto !important;
}

.report-bundle-item + .report-bundle-item {
  break-before: page !important;
  page-break-before: always !important;
}

.report-bundle-item .print-report {
  width: 210mm !important;
  height: 297mm !important;
  margin: 0 !important;
  padding: 0 !important;
  overflow: hidden !important;
}

.report-bundle-item .report-card-page {
  width: 210mm !important;
  max-width: 210mm !important;
  height: 297mm !important;
  min-height: 0 !important;
  max-height: 297mm !important;
  margin: 0 !important;
}

        }
      `}</style>

      {/* SCREEN TOOLBAR */}

      <header className="report-bundle-toolbar mb-6 flex flex-col gap-5 rounded-3xl border border-white/10 bg-slate-950/75 p-5 text-white shadow-2xl shadow-black/20 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white">
            Report Card Bundle
          </h1>

          <p className="mt-2 text-sm text-slate-300">
            Class: <span className="font-semibold text-white">{bundle.class.name}</span>
            {" · "}Students in this class:{" "}
            <span className="font-bold text-cyan-300">{Number(bundle.totalClassStudents ?? bundle.totalStudents ?? 0).toLocaleString("en-NG")}</span>
          </p>
          <p className="mt-1 text-sm text-slate-400">
            Reports ready: <span className="font-semibold text-white">{reports.length}</span>
          </p>
          {bundle.bundleAccess?.billingEnabled && (
            <div className="mt-2 space-y-1 text-sm" role="status">
              <p className="font-semibold text-amber-300">
                {bundle.bundleAccess.unlocked
                  ? "Full class report-card access is active for this term."
                  : "Report-card bundles are locked until payment is confirmed."}
              </p>
              {!bundle.bundleAccess.unlocked && (
                <p className="max-w-2xl text-slate-300">
                  One school-wide payment covers every active student in your school for this term, across all classes. After payment is confirmed, you can generate, print and download each class bundle.
                </p>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {bundle.bundleAccess?.billingEnabled && !bundle.bundleAccess.unlocked && (
            <div className="flex w-full max-w-3xl flex-wrap items-stretch gap-3">
              <button type="button" onClick={() => { setBillingCycle("termly"); setBillingQuote(null); }} aria-pressed={billingCycle === "termly"} className={`min-w-[210px] flex-1 rounded-xl border-2 px-4 py-3 text-left text-sm font-semibold transition ${billingCycle === "termly" ? "border-cyan-300 bg-cyan-300/10 text-cyan-100 ring-2 ring-cyan-300/20" : "border-white/15 bg-white/[0.04] text-slate-200 hover:border-cyan-300/50"}`}>Pay Per Term</button>
              <button type="button" onClick={() => { setBillingCycle("annually"); setBillingQuote(null); }} aria-pressed={billingCycle === "annually"} className={`min-w-[230px] flex-1 rounded-xl border-2 px-4 py-3 text-left text-sm font-semibold transition ${billingCycle === "annually" ? "border-emerald-300 bg-emerald-300/10 text-emerald-100 ring-2 ring-emerald-300/20" : "border-white/15 bg-white/[0.04] text-slate-200 hover:border-emerald-300/50"}`}>Pay Full Session · Save 10%</button>
              {billingCycle === "termly" && <>
              <button
                type="button"
                onClick={() => setPaymentTiming("pay_now")}
                aria-pressed={paymentTiming === "pay_now"}
                className={`rounded-xl border px-4 py-3 text-sm font-semibold transition ${paymentTiming === "pay_now" ? "border-cyan-300 bg-cyan-300/10 text-cyan-100" : "border-white/15 bg-white/[0.04] text-slate-200 hover:border-cyan-300/50"}`}
              >
                Pay Now
              </button>
              <button
                type="button"
                onClick={() => setPaymentTiming("end_of_term")}
                aria-pressed={paymentTiming === "end_of_term"}
                className={`rounded-xl border px-4 py-3 text-sm font-semibold transition ${paymentTiming === "end_of_term" ? "border-cyan-300 bg-cyan-300/10 text-cyan-100" : "border-white/15 bg-white/[0.04] text-slate-200 hover:border-cyan-300/50"}`}
              >
                Pay at End of Term
              </button>
              </>}
              <button
                type="button"
                onClick={() => void prepareReportBillingQuote()}
                disabled={billingLoading}
                className="rounded-xl bg-cyan-400 px-6 py-3 text-sm font-extrabold text-slate-950 shadow-lg shadow-cyan-950/30 disabled:opacity-50"
              >
                {billingLoading ? "Please wait..." : "Continue"}
              </button>
            </div>
          )}
          {(!bundle.bundleAccess?.billingEnabled || bundle.bundleAccess.unlocked) && (
            <>
              <PrintButton />
              <DownloadPdfButton
                onClick={() => window.print()}
              />
            </>
          )}
        </div>
      </header>

      {billingError && (
        <div role="alert" className="mb-4 rounded-xl border border-red-400/30 bg-red-950/50 p-3 text-sm text-red-200">
          {billingError}
        </div>
      )}
      {billingQuote && (
        <section className="mb-6 rounded-2xl border border-cyan-300/25 bg-slate-900/90 p-5 text-white shadow-xl">
          <h2 className="text-lg font-bold text-white">{billingCycle === "annually" ? (billingQuote.isEnrolmentTopUp ? "Full-session school-wide enrolment top-up" : "Full academic session report-card payment") : (billingQuote.isEnrolmentTopUp ? "Additional school-wide enrolment payment" : "School-wide report-card payment for this term")}</h2>
          <p className="mt-2 text-sm text-slate-300">
            Invoice {billingQuote.invoiceNumber} · {billingQuote.studentCount} active students across your school ·
            {" "}{new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 }).format(Number(billingQuote.amount || 0))}
          </p>
          {billingCycle === "annually" && <p className="mt-2 text-sm text-emerald-300">Covers all active students across every class for all three terms with a 10% upfront-payment discount. {billingQuote.alreadyCovered ? "This session is already covered." : billingQuote.topUpRequired ? `Only the enrolment difference for ${billingQuote.remainingTerms} remaining term(s) is due.` : ""}</p>}{billingQuote.isEnrolmentTopUp ? <p className="mt-2 text-sm text-amber-300">Your school has added students beyond the capacity covered by its earlier payment. The amount above is only the difference; your previous payment remains credited. New tier total: {new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 }).format(Number(billingQuote.targetTotalAmount || 0))}.</p> : <p className="mt-2 text-xs text-slate-400">{billingCycle === "annually" ? "This payment unlocks report-card generation for all three terms in this academic session." : "This payment unlocks the complete report-card bundle for this school, session and term."} Normal school operations remain available.</p>}
          {billingCycle === "termly" && billingQuote.paymentTiming === "end_of_term" && billingQuote.dueDate && (
            <p className="mt-2 text-sm text-amber-700">
              Payment scheduled for the end of this term ({new Date(billingQuote.dueDate).toLocaleDateString("en-NG")}). Full report-card generation and export remain locked until payment is confirmed.
            </p>
          )}
          {billingQuote.alreadyCovered || billingQuote.status === "paid" || billingQuote.status === "waived" ? (
            <p className="mt-3 text-sm font-semibold text-emerald-300">{billingCycle === "annually" ? "All three terms are already covered by the full-session payment." : "This term is already settled."}</p>
          ) : (
            <button
              type="button"
              onClick={() => void startReportBillingCheckout()}
              disabled={billingLoading}
              className="mt-4 rounded-xl bg-cyan-500 px-5 py-3 text-sm font-bold text-slate-950 disabled:opacity-50"
            >
              {billingLoading ? "Connecting to Paystack..." : billingQuote.paymentTiming === "end_of_term" ? "Pay early with Paystack" : "Pay securely with Paystack"}
            </button>
          )}
        </section>
      )}

      {/* REPORTS — ONE WRAPPER PER STUDENT */}

      <div className="report-bundle-list">
        {reports.map((item, index) => {
          const rc = item.reportCard!;

          return (
            <section
              key={rc.student?._id ?? index}
              className="report-bundle-item rounded-md bg-white p-4 shadow-sm print:rounded-none print:p-0 print:shadow-none"
            >
              <div className="print-report">
                <ReportCardTemplate
                  data={rc}
                  schoolName={schoolProfile?.schoolName}
                  schoolAddress={schoolProfile?.address}
                  schoolLogo={schoolProfile?.logoUrl}
                   schoolPhone={schoolProfile?.phone}
                   schoolEmail={schoolProfile?.email}
                   schoolMotto={schoolProfile?.motto}
                 principalSignature={schoolProfile?.principalSignature}
                 schoolStamp={schoolProfile?.schoolStamp}
                  brandColor={
                    schoolProfile?.themeColor || "#12395B"
                  }
                />
              </div>
            </section>
          );
        })}
      </div>
    </main>
  );
}
