


"use client";

import { useEffect, useState } from "react";
import axios from "axios";

import OnboardingForm from "../../components/onboarding/OnboardinForm";
import type { OnboardingFormValues } from "../../types/onboarding";
import { useTenant } from "../../components/tenant/TenantProvider";

const api = axios.create({
  baseURL:
    process.env.NEXT_PUBLIC_API_URL ||
    "https://edutrack-dpui.onrender.com/api",
  withCredentials: true,
});

const MAX_LOGO_SIZE = 2 * 1024 * 1024;
const ALLOWED_LOGO_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
];

export default function OnboardingPage() {
  const { clearTenant } = useTenant();

  const [form, setForm] = useState<OnboardingFormValues>({
    schoolName: "",
    slug: "",
    adminFirstName: "",
    adminLastName: "",
    adminEmail: "",
    phone: "",
    address: "",
    studentCount: "",
    plan: "starter",
    billingCycle: "monthly",
    adminPassword: "",
    confirmPassword: "",
  });

  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [isTrial, setIsTrial] = useState(false);

  // Keep the actual file for multipart upload and a data URL for preview.
  const [schoolLogoFile, setSchoolLogoFile] =
    useState<File | null>(null);
  const [logoDataUrl, setLogoDataUrl] = useState("");
  const [logoFileName, setLogoFileName] = useState("");
  const [logoError, setLogoError] = useState("");

  useEffect(() => {
    clearTenant();
  }, [clearTenant]);

  function updateForm(
    field: keyof OnboardingFormValues,
    value: string
  ) {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  }

  function validateStep1() {
    if (!form.schoolName.trim()) {
      return "School name is required.";
    }

    const slug = form.slug.trim();

    if (!slug) {
      return "School portal address is required.";
    }

    if (
      slug.length < 3 ||
      slug.length > 50 ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
    ) {
      return "Use 3–50 lowercase letters or numbers, with single hyphens between words.";
    }

    if (!form.adminFirstName.trim()) {
      return "Administrator first name is required.";
    }

    if (!form.adminLastName.trim()) {
      return "Administrator last name is required.";
    }

    if (!form.adminEmail.trim()) {
      return "Administrator email is required.";
    }

    return "";
  }

  function validateStep3() {
    if (!form.adminPassword) {
      return "Password is required.";
    }

    if (form.adminPassword.length < 6) {
      return "Password must contain at least 6 characters.";
    }

    if (form.adminPassword !== form.confirmPassword) {
      return "Passwords do not match.";
    }

    return "";
  }

  function clearSelectedLogo() {
    setSchoolLogoFile(null);
    setLogoDataUrl("");
    setLogoFileName("");

    const input = document.getElementById(
      "school-logo"
    ) as HTMLInputElement | null;

    if (input) {
      input.value = "";
    }
  }

  async function handleLogoChange(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];

    setLogoError("");

    // If the user cancels the picker, preserve the existing selection.
    if (!file) return;

    if (!ALLOWED_LOGO_TYPES.includes(file.type)) {
      setLogoError("Choose a PNG, JPG, or WebP image.");
      clearSelectedLogo();
      return;
    }

    if (file.size > MAX_LOGO_SIZE) {
      setLogoError("Logo must be 2 MB or smaller.");
      clearSelectedLogo();
      return;
    }

    try {
      const dataUrl = await new Promise<string>(
        (resolve, reject) => {
          const reader = new FileReader();

          reader.onload = () => {
            if (typeof reader.result === "string") {
              resolve(reader.result);
            } else {
              reject(new Error("Could not read the image."));
            }
          };

          reader.onerror = () => {
            reject(new Error("Could not read the selected logo."));
          };

          reader.readAsDataURL(file);
        }
      );

      setSchoolLogoFile(file);
      setLogoDataUrl(dataUrl);
      setLogoFileName(file.name);
    } catch {
      clearSelectedLogo();
      setLogoError("Could not load this image. Please try another.");
    }
  }

  function removeLogo() {
    clearSelectedLogo();
    setLogoError("");
  }

  function next() {
    setError("");

    const validationError =
      step === 1
        ? validateStep1()
        : step === 2 && (!Number.isSafeInteger(Number(form.studentCount)) || Number(form.studentCount) < 1)
          ? "Enter a valid student count before continuing."
          : step === 2 && Number(form.studentCount) > 2000
            ? "Schools above 2,000 students need a custom quote. Please contact EduTrack before paid onboarding."
            : "";

    if (validationError) {
      setError(validationError);
      return;
    }

    setStep((current) => Math.min(current + 1, 3));
  }

  function back() {
    setError("");
    setStep((current) => Math.max(current - 1, 1));
  }

  function buildOnboardingFormData() {
    const formData = new FormData();

    formData.append("schoolName", form.schoolName.trim());
    formData.append("slug", form.slug.trim());
    formData.append(
      "adminFirstName",
      form.adminFirstName.trim()
    );
    formData.append(
      "adminLastName",
      form.adminLastName.trim()
    );
    formData.append(
      "adminEmail",
      form.adminEmail.trim().toLowerCase()
    );
    formData.append("adminPassword", form.adminPassword);
    formData.append("phone", form.phone.trim());
    formData.append("address", form.address.trim());
    formData.append("studentCount", form.studentCount);
    formData.append("plan", form.plan);
    formData.append("billingCycle", form.billingCycle);
    formData.append("isTrial", String(isTrial));
    formData.append(
      "callbackUrl",
      `${window.location.origin}/onboarding/success`
    );

    // Must match uploadLogo.single("logo") on the backend.
    if (schoolLogoFile) {
      formData.append("logo", schoolLogoFile);
    }

    return formData;
  }

  async function submit() {
    if (submitting) return;

    const step1Error = validateStep1();

    if (step1Error) {
      setError(step1Error);
      setStep(1);
      return;
    }

    const step3Error = validateStep3();

    if (step3Error) {
      setError(step3Error);
      setStep(3);
      return;
    }

    if (logoError) {
      setError(logoError);
      setStep(1);
      return;
    }

    try {
      setSubmitting(true);
      setError("");

      const formData = buildOnboardingFormData();

      if (isTrial) {
        const response = await api.post(
          "/onboarding/trial",
          formData
        );

        const publicUrl =
          response.data?.data?.publicUrl ||
          response.data?.data?.landingPage;

        if (!publicUrl) {
          throw new Error(
            "School was created, but its portal URL was not returned."
          );
        }

        window.location.assign(publicUrl);
        return;
      }

      const response = await api.post(
        "/onboarding/paystack/initialize",
        formData
      );

      const checkoutUrl =
        response.data?.authorizationUrl ||
        response.data?.data?.authorizationUrl;

      if (!checkoutUrl) {
        throw new Error(
          "Paystack checkout URL was not returned."
        );
      }

      window.location.assign(checkoutUrl);
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        setError(
          err.response?.data?.message ||
            err.message ||
            "Registration could not continue. Please try again."
        );
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError(
          "Registration could not continue. Please try again."
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="relative min-h-screen overflow-hidden bg-gradient-to-br from-slate-950 via-slate-900 to-cyan-950 px-4 py-8 text-white sm:py-12">
      <div className="pointer-events-none absolute -left-28 top-24 h-80 w-80 rounded-full bg-cyan-500/10 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-10 h-96 w-96 rounded-full bg-blue-500/10 blur-3xl" />
      <div className="relative mx-auto max-w-5xl">
        <header className="mb-9 rounded-3xl border border-white/10 bg-white/[0.04] p-6 shadow-xl shadow-black/10 backdrop-blur sm:p-8">
          <p className="mb-2 text-sm font-semibold uppercase tracking-widest text-cyan-400">
            EduTrack School Management
          </p>

          <h1 className="text-3xl font-bold sm:text-4xl">
            Create Your School
          </h1>

          <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300">
            Set up your school portal, enter your student enrolment,
            choose a billing period, and create your administrator account.
          </p>
        </header>

        <section className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[
            ["Less paperwork", "Keep student, staff and school records organised in one place."],
            ["Better fee control", "Track invoices, payments and outstanding balances."],
            ["Clear academic progress", "Manage attendance, results and professional report cards."],
            ["Connected school community", "Keep teachers, parents and students connected to school updates."],
            ["Faster administration", "Reduce repetitive work with imports, summaries and central records."],
            ["Better decisions", "See the information school leaders need to manage confidently."],
          ].map(([title, description]) => (
            <div key={title} className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
              <h2 className="font-semibold text-white">{title}</h2>
              <p className="mt-1 text-sm leading-5 text-slate-400">{description}</p>
            </div>
          ))}
        </section>

        {error && (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-red-400/30 bg-red-500/10 p-4 text-sm text-red-200"
          >
            {error}
          </div>
        )}

        {/* School logo */}
        <section className="mb-6 rounded-3xl border border-white/10 bg-slate-900/75 p-5 shadow-xl shadow-black/10 backdrop-blur sm:p-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-white/[0.05]">
              {logoDataUrl ? (
                <img
                  src={logoDataUrl}
                  alt="School logo preview"
                  className="h-full w-full object-contain p-2"
                />
              ) : (
                <div className="px-2 text-center">
                  <span className="text-3xl text-cyan-400">+</span>
                  <p className="text-xs text-slate-400">
                    School logo
                  </p>
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-semibold">
                Add Your School Logo
              </h2>

              <p className="mt-1 text-sm leading-6 text-slate-400">
                Add your official school logo for your portal and
                school documents. PNG, JPG, and WebP images up to
                2 MB are supported.
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <label
                  htmlFor="school-logo"
                  className="inline-flex cursor-pointer items-center rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400"
                >
                  {logoDataUrl ? "Choose another logo" : "Upload logo"}
                </label>

                <input
                  id="school-logo"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleLogoChange}
                  className="sr-only"
                />

                {logoDataUrl && (
                  <button
                    type="button"
                    onClick={removeLogo}
                    className="rounded-lg border border-white/15 px-4 py-2.5 text-sm text-slate-200 hover:bg-white/5"
                  >
                    Remove logo
                  </button>
                )}
              </div>

              {logoFileName && (
                <p className="mt-2 break-all text-xs text-slate-400">
                  Selected: {logoFileName}
                </p>
              )}

              {logoError && (
                <p role="alert" className="mt-2 text-sm text-red-300">
                  {logoError}
                </p>
              )}

              <p className="mt-2 text-xs text-slate-500">
                Optional — you can add a logo later.
              </p>
            </div>
          </div>
        </section>

        {/* Explicit start option: paid subscription is the default. */}
        <section className="mb-6 rounded-3xl border border-white/10 bg-slate-900/85 p-5 shadow-xl backdrop-blur sm:p-6">
          <div className="mb-4">
            <h2 className="text-xl font-bold">How would you like to start?</h2>
            <p className="mt-2 text-sm leading-6 text-slate-300">
              Choose a 7-day free trial to explore EduTrack, or start with a paid subscription. If you do not select the trial, you will continue to Paystack checkout. Registration alone does not activate a free trial.
            </p>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <button
              type="button"
              aria-pressed={!isTrial}
              onClick={() => { setIsTrial(false); setError(""); }}
              className={`rounded-2xl border p-5 text-left transition ${!isTrial ? "border-cyan-400 bg-cyan-400/10 ring-1 ring-cyan-400/40" : "border-white/10 bg-white/[0.03] hover:border-white/25"}`}
            >
              <span className="text-xs font-bold uppercase tracking-wider text-cyan-300">Paid subscription · selected by default</span>
              <span className="mt-2 block text-lg font-bold text-white">Start with a subscription</span>
              <span className="mt-2 block text-sm leading-6 text-slate-300">Choose monthly, per-term or annual billing. Complete payment to unlock the full school management system.</span>
              <span className="mt-3 block text-xs font-semibold text-cyan-200">Limited setup access is available before payment.</span>
            </button>
            <button
              type="button"
              aria-pressed={isTrial}
              onClick={() => { setIsTrial(true); setError(""); }}
              className={`rounded-2xl border p-5 text-left transition ${isTrial ? "border-emerald-400 bg-emerald-400/10 ring-1 ring-emerald-400/40" : "border-white/10 bg-white/[0.03] hover:border-white/25"}`}
            >
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-300">Optional trial</span>
              <span className="mt-2 block text-lg font-bold text-white">Try EduTrack free for 7 days</span>
              <span className="mt-2 block text-sm leading-6 text-slate-300">Explore the platform and complete your school setup before deciding to subscribe.</span>
              <span className="mt-3 block text-xs font-semibold text-emerald-200">{isTrial ? "Free trial selected" : "Select this option to activate the trial"}</span>
            </button>
          </div>
          <p className="mt-4 text-xs leading-5 text-slate-500">
            Your choice is applied when you submit registration. Paid accounts remain in setup-only mode until payment is verified; trial accounts receive the 7-day trial.
          </p>
        </section>

        {/* Onboarding steps */}
        <section className="rounded-3xl border border-white/10 bg-slate-900/90 p-5 shadow-2xl shadow-black/20 ring-1 ring-white/5 backdrop-blur sm:p-8">
          <div className="mb-6 flex items-center gap-2">
            {[1, 2, 3].map((number) => (
              <div
                key={number}
                className="flex flex-1 items-center gap-2"
              >
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                    step >= number
                      ? "bg-cyan-400 text-slate-950"
                      : "bg-white/10 text-slate-400"
                  }`}
                >
                  {number}
                </div>

                <span className="hidden text-xs text-slate-400 sm:inline">
                  {number === 1
                    ? "School details"
                    : number === 2
                      ? "Plan"
                      : "Account"}
                </span>

                {number < 3 && (
                  <div className="h-px flex-1 bg-white/10" />
                )}
              </div>
            ))}
          </div>

          <OnboardingForm
            values={form}
            onChange={updateForm}
            onSubmit={submit}
            submitting={submitting}
            step={step}
            onNext={next}
            onBack={back}
          />
        </section>

        <p className="mt-6 text-center text-xs leading-5 text-slate-500">
          By creating your school account, you confirm that you are
          authorized to register this school on EduTrack.
        </p>
      </div>
    </main>
  );
}
