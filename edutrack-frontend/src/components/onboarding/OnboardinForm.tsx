"use client";

import FormInput from "../../components/ui/FormInput";
import type { OnboardingFormValues } from "../../types/onboarding";
type OnboardingFormProps = {
  values: OnboardingFormValues;
  onChange: (field: keyof OnboardingFormValues, value: string) => void;
  onSubmit: () => void;
  submitting?: boolean;
  step: number;
  onNext: () => void;
  onBack: () => void;
};


export default function OnboardingForm({
  values,
  onChange,
  onSubmit,
  submitting = false,
  step,
  onNext,
  onBack,
}: OnboardingFormProps) {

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
      )}
    </div>
  );
}
