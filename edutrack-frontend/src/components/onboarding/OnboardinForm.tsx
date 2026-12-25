"use client";

import FormInput from "../../components/ui/FormInput";
import type { OnboardingFormValues } from "../../types/onboarding";
type EduTrackBillingCycle = "monthly" | "termly" | "annually";

type OnboardingFormProps = {
  values: OnboardingFormValues;
  onChange: (field: keyof OnboardingFormValues, value: string) => void;
  onSubmit: () => void;
  submitting?: boolean;
  step: number;
  onNext: () => void;
  onBack: () => void;
};

const enrolmentTiers = [
  { min: 1, max: 49, termly: 15000 },
  { min: 50, max: 100, termly: 20000 },
  { min: 101, max: 200, termly: 27000 },
  { min: 201, max: 350, termly: 40000 },
  { min: 351, max: 500, termly: 60000 },
  { min: 501, max: 750, termly: 80000 },
  { min: 751, max: 1000, termly: 100000 },
  { min: 1001, max: 1500, termly: 130000 },
  { min: 1501, max: 2000, termly: 160000 },
];

function getDisplayedPrice(studentCount: number, billingCycle: EduTrackBillingCycle) {
  const tier = enrolmentTiers.find((item) => studentCount >= item.min && studentCount <= item.max);
  if (!tier) return null;
  if (billingCycle === "monthly") return Math.ceil(tier.termly / 3);
  if (billingCycle === "annually") return Math.round(tier.termly * 3 * 0.9);
  return tier.termly;
}

const cycles: { label: string; value: EduTrackBillingCycle; hint: string }[] = [
  { label: "Monthly", value: "monthly", hint: "Pay every month" },
  { label: "Per term", value: "termly", hint: "Pay once each academic term" },
  { label: "Annually", value: "annually", hint: "Save 10% with upfront annual payment" },
];

export default function OnboardingForm({
  values,
  onChange,
  onSubmit,
  submitting = false,
  step,
  onNext,
  onBack,
}: OnboardingFormProps) {
  const cycle = (values.billingCycle || "monthly") as EduTrackBillingCycle;
  const studentCount = Number(values.studentCount || 0);
  const displayedPrice = getDisplayedPrice(studentCount, cycle);

  return (
    <div className="space-y-7">
      {step === 1 && (
        <>
          <div className="grid gap-5 md:grid-cols-2">
            <FormInput
              label="School Name"
              name="schoolName"
              value={values.schoolName || ""}
              placeholder="Al-Huda Academy"
              onChange={(value) => onChange("schoolName", value)}
            />
            <FormInput
              label="Choose Your School Portal Address"
              name="slug"
              value={values.slug || ""}
              placeholder="al-huda-academy"
              onChange={(value) =>
                onChange(
                  "slug",
                  value.toLowerCase().trim().replace(/[^a-z0-9-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "")
                )
              }
            />
            <div className="md:col-span-2 rounded-2xl border border-cyan-400/25 bg-cyan-400/5 p-5">
              <p className="text-sm font-semibold text-cyan-200">Your school’s public portal URL</p>
              <p className="mt-2 break-all text-lg font-bold text-white">
                {values.slug?.trim() ? `${values.slug.trim()}.edutrack.cloud` : "your-school.edutrack.cloud"}
              </p>
              <p className="mt-2 text-sm leading-6 text-slate-300">
                Choose a short, memorable address to share with parents and students.
              </p>
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <FormInput label="Admin First Name" name="adminFirstName" value={values.adminFirstName || ""} placeholder="First name" onChange={(value) => onChange("adminFirstName", value)} />
            <FormInput label="Admin Last Name" name="adminLastName" value={values.adminLastName || ""} placeholder="Last name" onChange={(value) => onChange("adminLastName", value)} />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <FormInput label="Admin Email" name="email" type="email" value={values.adminEmail || ""} placeholder="admin@school.com" onChange={(value) => onChange("adminEmail", value)} />
            <FormInput label="Phone" name="phone" value={values.phone || ""} placeholder="080..." onChange={(value) => onChange("phone", value)} />
          </div>
          <FormInput label="Address" name="address" value={values.address || ""} placeholder="School address" onChange={(value) => onChange("address", value)} />
          <button type="button" onClick={onNext} className="btn-primary min-h-12 rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 px-6 font-bold text-slate-950">
            Continue
          </button>
        </>
      )}

      {step === 2 && (
        <>
          <div className="rounded-2xl border border-cyan-400/20 bg-cyan-400/5 p-5">
            <h2 className="text-lg font-semibold">Your EduTrack access</h2>
            <p className="mt-2 text-sm leading-7 text-slate-300">Your school can use the available EduTrack platform features without a monthly, termly or annual platform subscription. There is no 7-day trial.</p>
          </div>
          <div className="rounded-2xl border border-cyan-400/20 bg-cyan-400/5 p-5">
            <h3 className="font-semibold text-white">Separate report-card billing</h3>
            <p className="mt-2 text-sm leading-7 text-slate-300">Report-card generation and export are billed per academic term, based on active student enrolment. When you prepare report cards, you can choose Pay Now or Pay at End of Term. Full generation and export unlock after payment is confirmed.</p>
            <p className="mt-2 text-xs leading-5 text-slate-400">School-fee payments are separate and are not used to settle EduTrack report-card invoices.</p>
          </div>
          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-between">
            <button type="button" onClick={onBack} className="btn-secondary min-h-12 rounded-xl border border-white/15 px-6 font-semibold text-white">Back</button>
            <button type="button" onClick={onNext} className="btn-primary">Continue</button>
          </div>
        </>
      )}

      {step === 3 && (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            <FormInput label="Password" name="adminPassword" type="password" value={values.adminPassword || ""} placeholder="Enter password" onChange={(value) => onChange("adminPassword", value)} />
            <FormInput label="Confirm Password" name="confirmPassword" type="password" value={values.confirmPassword || ""} placeholder="Confirm password" onChange={(value) => onChange("confirmPassword", value)} />
          </div>
          <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-6">
            <h3 className="text-lg font-semibold">Registration summary</h3>
            <div className="mt-4 space-y-2 text-sm text-slate-300">
              <p>School: <strong>{values.schoolName || "-"}</strong></p>
              <p>Platform access: <strong className="text-emerald-300">Available without a subscription</strong></p>
              <p>Report cards: <strong className="text-cyan-300">Billed separately per academic term</strong></p>
            </div>
          </div>
          <div className="flex gap-3">
            <button type="button" onClick={onBack} className="btn-secondary">Back</button>
            <button type="button" onClick={onSubmit} className="btn-primary" disabled={submitting}>
              {submitting ? "Creating..." : "Create School Account"}
            </button>
          </div>
        </>
      )}}
    </div>
  );
}
