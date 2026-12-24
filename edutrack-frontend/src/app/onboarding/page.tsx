"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import { Check, Compass, GraduationCap, ShieldCheck, Sparkles } from "lucide-react";

import OnboardingForm from "../../components/onboarding/OnboardinForm";
import type { OnboardingFormValues } from "../../types/onboarding";
import { useTenant } from "../../components/tenant/TenantProvider";

const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || "https://edutrack-dpui.onrender.com/api",
  withCredentials: true,
});

const MAX_LOGO_SIZE = 2 * 1024 * 1024;
const ALLOWED_LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"];
const journey = [
  { title: "Your school", hint: "Create your school space", icon: GraduationCap },
  { title: "Your plan", hint: "Choose the right fit", icon: Compass },
  { title: "Your account", hint: "Secure your access", icon: ShieldCheck },
];

export default function OnboardingPage() {
  const { clearTenant } = useTenant();
  const [form, setForm] = useState<OnboardingFormValues>({
    schoolName: "", slug: "", adminFirstName: "", adminLastName: "",
    adminEmail: "", phone: "", address: "", studentCount: "",
    plan: "starter", billingCycle: "monthly", adminPassword: "", confirmPassword: "",
  });
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [isTrial, setIsTrial] = useState(false);
  const [schoolLogoFile, setSchoolLogoFile] = useState<File | null>(null);
  const [logoDataUrl, setLogoDataUrl] = useState("");
  const [logoError, setLogoError] = useState("");

  useEffect(() => { clearTenant(); if (new URLSearchParams(window.location.search).get("trial") === "1") setIsTrial(true); }, [clearTenant]);

  function updateForm(field: keyof OnboardingFormValues, value: string) {
    setForm((previous) => ({ ...previous, [field]: value }));
  }

  function validateStep1() {
    if (!form.schoolName.trim()) return "Add your school name to continue.";
    const slug = form.slug.trim();
    if (!slug) return "Choose your school portal address.";
    if (slug.length < 3 || slug.length > 50 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      return "Use 3–50 lowercase letters or numbers, separated by single hyphens.";
    }
    if (!form.adminFirstName.trim() || !form.adminLastName.trim()) return "Enter the administrator's first and last name.";
    if (!form.adminEmail.trim()) return "Enter the administrator's email address.";
    return "";
  }

  function validateStep3() {
    if (!form.adminPassword) return "Create a password for your school account.";
    if (form.adminPassword.length < 6) return "Your password must contain at least 6 characters.";
    if (form.adminPassword !== form.confirmPassword) return "The passwords do not match.";
    return "";
  }

  function next() {
    setError("");
    const issue = step === 1 ? validateStep1()
      : step === 2 && (!Number.isSafeInteger(Number(form.studentCount)) || Number(form.studentCount) < 1)
        ? "Enter a valid number of students."
        : step === 2 && Number(form.studentCount) > 2000
          ? "Schools above 2,000 students need a custom quote. Contact EduTrack to continue."
          : "";
    if (issue) { setError(issue); return; }
    setStep((current) => Math.min(current + 1, 3));
  }

  function back() { setError(""); setStep((current) => Math.max(current - 1, 1)); }

  async function handleLogoChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setLogoError("");
    if (!file) return;
    if (!ALLOWED_LOGO_TYPES.includes(file.type)) { setLogoError("Choose a PNG, JPG or WebP image."); return; }
    if (file.size > MAX_LOGO_SIZE) { setLogoError("Your logo must be 2 MB or smaller."); return; }
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Could not read image."));
        reader.onerror = () => reject(new Error("Could not read image."));
        reader.readAsDataURL(file);
      });
      setSchoolLogoFile(file);
      setLogoDataUrl(dataUrl);
    } catch { setLogoError("We couldn't load that image. Please try another."); }
  }

  async function submit() {
    if (submitting) return;
    const firstIssue = validateStep1();
    if (firstIssue) { setError(firstIssue); setStep(1); return; }
    const accountIssue = validateStep3();
    if (accountIssue) { setError(accountIssue); setStep(3); return; }
    if (logoError) { setError(logoError); setStep(1); return; }

    const payload = new FormData();
    payload.append("schoolName", form.schoolName.trim());
    payload.append("slug", form.slug.trim());
    payload.append("adminFirstName", form.adminFirstName.trim());
    payload.append("adminLastName", form.adminLastName.trim());
    payload.append("adminEmail", form.adminEmail.trim().toLowerCase());
    payload.append("adminPassword", form.adminPassword);
    payload.append("phone", form.phone.trim());
    payload.append("address", form.address.trim());
    payload.append("studentCount", form.studentCount);
    payload.append("plan", form.plan);
    payload.append("billingCycle", form.billingCycle);
    payload.append("isTrial", String(isTrial));
    payload.append("callbackUrl", `${window.location.origin}/onboarding/success`);
    if (schoolLogoFile) payload.append("logo", schoolLogoFile);

    try {
      setSubmitting(true);
      setError("");
      if (isTrial) {
        const response = await api.post("/onboarding/trial", payload);
        const publicUrl = response.data?.data?.publicUrl || response.data?.data?.landingPage;
        if (!publicUrl) throw new Error("Your school was created, but its portal address was not returned.");
        window.location.assign(publicUrl);
        return;
      }
      const response = await api.post("/onboarding/paystack/initialize", payload);
      const checkoutUrl = response.data?.authorizationUrl || response.data?.data?.authorizationUrl;
      if (!checkoutUrl) throw new Error("We couldn't open the payment page. Please try again.");
      window.location.assign(checkoutUrl);
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) setError(err.response?.data?.message || err.message || "We couldn't complete registration. Please try again.");
      else setError(err instanceof Error ? err.message : "We couldn't complete registration. Please try again.");
    } finally { setSubmitting(false); }
  }

  const progress = Math.round((step / journey.length) * 100);

  return (
    <main className="relative min-h-screen overflow-hidden bg-slate-950 px-4 py-8 text-white sm:py-12">
      <div aria-hidden="true" className="pointer-events-none absolute -left-24 top-20 h-80 w-80 rounded-full bg-cyan-500/10 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -right-24 bottom-0 h-96 w-96 rounded-full bg-blue-500/10 blur-3xl" />
      <div className="relative mx-auto max-w-3xl">
        <header className="mb-7 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-300/20 bg-cyan-300/10 text-cyan-300">
            <Sparkles size={27} />
          </div>
          <p className="text-xs font-bold uppercase tracking-[0.24em] text-cyan-300">Welcome to EduTrack</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Let’s set up your school.</h1>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-slate-400">Three simple steps. We’ll guide you as you go — your progress is clear, and help is always within reach.</p>
        </header>

        <section className="mb-6 rounded-3xl border border-white/10 bg-white/[0.04] p-4 sm:p-5">
          <div className="grid grid-cols-3 gap-2">
            {journey.map((item, index) => {
              const Icon = item.icon;
              const active = step === index + 1;
              const complete = step > index + 1;
              return (
                <div key={item.title} className="min-w-0 text-center">
                  <div className={`mx-auto flex h-10 w-10 items-center justify-center rounded-xl ${active ? "bg-cyan-300 text-slate-950" : complete ? "bg-emerald-400/15 text-emerald-300" : "bg-white/5 text-slate-500"}`}>
                    {complete ? <Check size={19} /> : <Icon size={19} />}
                  </div>
                  <p className={`mt-2 text-xs font-bold sm:text-sm ${active ? "text-white" : "text-slate-400"}`}>{item.title}</p>
                  <p className="mt-1 hidden text-[11px] text-slate-500 sm:block">{item.hint}</p>
                </div>
              );
            })}
          </div>
          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-cyan-300 transition-all duration-500" style={{ width: `${progress}%` }} />
          </div>
          <p className="mt-2 text-right text-[11px] text-slate-500">Step {step} of 3</p>
        </section>

        {error && <div role="alert" className="mb-5 rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-sm text-red-200">{error}</div>}

        <section className="rounded-3xl border border-white/10 bg-slate-900/90 p-5 shadow-2xl sm:p-7">
          {step === 1 && (
            <div className="mb-5 flex items-center gap-3 rounded-2xl bg-cyan-300/5 p-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-cyan-300/10 text-cyan-300"><GraduationCap size={22} /></div>
              <div><h2 className="font-semibold">First, tell us about your school</h2><p className="text-xs text-slate-400">This creates your school’s identity and portal.</p></div>
            </div>
          )}
          {step === 1 && (
            <div className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 p-3">
              <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-xl bg-white/5">
                {logoDataUrl ? <img src={logoDataUrl} alt="School logo preview" className="h-full w-full object-contain p-1" /> : <GraduationCap className="text-slate-500" size={24} />}
              </div>
              <div className="min-w-0 flex-1"><p className="text-sm font-semibold">School logo <span className="font-normal text-slate-500">· optional</span></p><p className="text-xs text-slate-500">Add your identity now or later.</p></div>
              <label htmlFor="school-logo" className="cursor-pointer rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-cyan-200 hover:bg-white/5">{logoDataUrl ? "Change" : "Add logo"}</label>
              <input id="school-logo" type="file" accept="image/png,image/jpeg,image/webp" onChange={handleLogoChange} className="sr-only" />
              {logoError && <p role="alert" className="w-full text-xs text-red-300">{logoError}</p>}
            </div>
          )}
          {step === 3 && (
            <div className="mb-5">
              <h2 className="font-semibold">How would you like to begin?</h2>
              <p className="mt-1 text-xs text-slate-400">Choose what feels right. You can get help if you need it.</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <button type="button" aria-pressed={!isTrial} onClick={() => setIsTrial(false)} className={`rounded-2xl border p-4 text-left transition ${!isTrial ? "border-cyan-300 bg-cyan-300/10" : "border-white/10 bg-white/[0.02]"}`}>
                  <p className="text-sm font-bold">Start with a plan</p><p className="mt-1 text-xs leading-5 text-slate-400">Pay securely to unlock all school features.</p>
                  <span className="mt-3 inline-flex rounded-full bg-cyan-300/10 px-2.5 py-1 text-[11px] font-semibold text-cyan-200">Setup access before payment</span>
                </button>
                <button type="button" aria-pressed={isTrial} onClick={() => setIsTrial(true)} className={`rounded-2xl border p-4 text-left transition ${isTrial ? "border-emerald-300 bg-emerald-300/10" : "border-white/10 bg-white/[0.02]"}`}>
                  <p className="text-sm font-bold">Explore free for 7 days</p><p className="mt-1 text-xs leading-5 text-slate-400">Try EduTrack before choosing a subscription.</p>
                  <span className="mt-3 inline-flex rounded-full bg-emerald-300/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-200">Free trial</span>
                </button>
              </div>
            </div>
          )}
          <OnboardingForm values={form} onChange={updateForm} onSubmit={submit} submitting={submitting} step={step} onNext={next} onBack={back} />
        </section>

        <div className="mt-5 flex items-center justify-center gap-2 text-center text-xs text-slate-500">
          <ShieldCheck size={15} className="shrink-0" />
          <span>Your school details are protected. Stuck? Our team can help you through every step.</span>
        </div>
      </div>
    </main>
  );
}
