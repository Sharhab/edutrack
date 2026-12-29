"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight, BarChart3, BookOpen, Check, CheckCircle2, ChevronDown,
  ClipboardCheck, Clock3, CreditCard, FileBarChart, GraduationCap,
  HeartHandshake, MessageCircle, School, ShieldCheck, Sparkles, Users, Wallet,
  X, Layers3, Search, Smartphone, TrendingUp,
} from "lucide-react";

const WHATSAPP_LINK = `https://wa.me/2347065602624?text=${encodeURIComponent(
  "Hello EduTrack, please help me understand report-card term billing for my school."
)}`;

const PUBLIC_API_BASE = (process.env.NEXT_PUBLIC_API_URL || "https://edutrack-dpui.onrender.com/api").replace(/\/$/, "");

type PublicSchool = {
  schoolName: string;
  slug: string;
  logoUrl: string;
  location: string;
  principalName: string;
};

type PublicTrustSnapshot = {
  activeSchoolCount: number;
  schools: PublicSchool[];
};

const features = [
  { icon: Users, title: "Student & staff records", description: "Keep profiles, class lists, parent details and school records organised." },
  { icon: ClipboardCheck, title: "Attendance", description: "Record and review attendance without searching through paper registers." },
  { icon: GraduationCap, title: "Results & report cards", description: "Manage scores, grading, performance summaries and report card generation." },
  { icon: Wallet, title: "Fees & finance", description: "Track fee payments, balances, receipts and payment history." },
  { icon: CreditCard, title: "Payments", description: "Support online school-fee payments when your school's payment setup is ready." },
  { icon: FileBarChart, title: "Reports & insights", description: "Bring academic and administrative information together for clearer decisions." },
  { icon: HeartHandshake, title: "Parent access", description: "Give parents a portal for relevant student information and school updates." },
  { icon: Sparkles, title: "AI-assisted tools", description: "Use AI-assisted workflows such as drafting student performance comments." },
];

const manualPainPoints = [
  "Student details are repeated across notebooks, spreadsheets and files.",
  "Finding an old record can mean searching through several places.",
  "Attendance, results and fee balances may be updated separately.",
  "Preparing report cards and summaries takes repeated manual work.",
  "Parents and staff may have to wait for information to be shared.",
];

const edutrackOutcomes = [
  "One organised place for student and school records.",
  "Faster access to information when staff need it.",
  "Connected attendance, results, fees and reporting workflows.",
  "More consistent report preparation and performance visibility.",
  "Relevant access for administrators, teachers, students and parents.",
];

const faqs = [
  { question: "What is EduTrack?", answer: "EduTrack is a school management platform that brings student records, attendance, results, report cards, fees, payments and parent access together." },
  { question: "Do new schools need a platform subscription?", answer: "No. New schools can use EduTrack without a platform subscription or 7-day trial. Report-card generation and export are billed separately for each academic term." },
  { question: "How is report-card billing calculated?", answer: "The report-card charge is based on active student enrolment and applies separately to each academic term." },
  { question: "When do we pay for report cards?", answer: "For each academic term, choose Pay Now or Pay at End of Term. Full report-card generation and export unlock after payment is confirmed." },
  { question: "What if our school has more than 2,000 students?", answer: "Schools above 2,000 students can contact our team for a custom quote." },
  { question: "Will someone help us get started?", answer: "Yes. The onboarding journey guides you through school details and secure account setup. You can also contact our team for help." },
];

function WhatsAppLink({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <a href={WHATSAPP_LINK} target="_blank" rel="noopener noreferrer" className={className}>{children}</a>;
}

export default function Home() {

  return (
    <main className="min-h-screen overflow-hidden bg-slate-50 text-slate-800">
      <Header />
      <section className="relative overflow-hidden bg-gradient-to-br from-slate-950 via-cyan-950 to-blue-950 text-white">
        <div aria-hidden="true" className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-cyan-400/20 blur-3xl" />
        <div className="relative mx-auto grid max-w-7xl gap-12 px-5 py-16 sm:px-8 sm:py-24 lg:grid-cols-2 lg:items-center lg:py-28">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-300/30 bg-white/10 px-4 py-2 text-sm font-semibold text-cyan-100">
              <Sparkles className="h-4 w-4" /> A clearer way to run your school
            </div>
            <h1 className="mt-6 max-w-2xl text-4xl font-black leading-tight tracking-tight sm:text-5xl lg:text-6xl">
              Less time chasing records. <span className="text-cyan-300">More time moving your school forward.</span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-8 text-slate-200 sm:text-lg">
              Replace scattered paperwork and disconnected tools with one school management platform for administration, teachers, parents and students.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/onboarding" className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-400 px-7 py-4 font-bold text-slate-950 shadow-lg transition hover:bg-cyan-300">
                Create your school account <ArrowRight className="h-5 w-5" />
              </Link>
              <WhatsAppLink className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/5 px-7 py-4 font-bold text-white transition hover:bg-white/10">
                <MessageCircle className="h-5 w-5" /> Talk to our team
              </WhatsAppLink>
            </div>
            <div className="mt-7 flex flex-wrap gap-x-5 gap-y-3 text-sm text-slate-200">
              {["Platform access without a subscription", "Pay only for report-card generation/export", "Choose when to pay each term"].map((item) => (
                <span key={item} className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-cyan-300" />{item}</span>
              ))}
            </div>
          </div>
          <DashboardPreview />
        </div>
      </section>

      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto grid max-w-7xl gap-6 px-5 py-8 sm:grid-cols-3 sm:px-8">
          <Benefit icon={Clock3} title="Give time back to your team" text="Reduce repeated paperwork and routine record searching." />
          <Benefit icon={Layers3} title="Bring work together" text="Connect important school information and daily workflows." />
          <Benefit icon={TrendingUp} title="See the bigger picture" text="Make academic and financial information easier to review." />
        </div>
      </section>

      <SchoolCommunitySection />

      <section className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-24">
        <SectionHeading eyebrow="THE DIFFERENCE" title="What does disconnected school management cost you?" description="Paper records and separate spreadsheets may seem familiar, but the work behind them adds up. Here is what changes when your school has one organised system." />
        <div className="mt-10 grid gap-5 lg:grid-cols-2">
          <article className="rounded-3xl border border-amber-200 bg-amber-50/70 p-6 sm:p-8">
            <div className="flex items-center gap-3"><div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-100 text-amber-800"><Search className="h-5 w-5" /></div><div><p className="text-xs font-bold uppercase tracking-wider text-amber-800">Without one connected system</p><h3 className="text-xl font-black text-slate-950">The hidden cost of manual work</h3></div></div>
            <ul className="mt-7 space-y-4">{manualPainPoints.map((item) => <li key={item} className="flex gap-3 text-sm leading-6 text-slate-700"><X className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />{item}</li>)}</ul>
            <p className="mt-7 rounded-xl bg-white/80 p-4 text-sm leading-6 text-amber-950">The cost is often measured in staff time, repeated effort, delayed information and avoidable administrative stress—not just money spent on stationery.</p>
          </article>
          <article className="rounded-3xl border border-cyan-200 bg-gradient-to-br from-cyan-50 to-blue-50 p-6 sm:p-8">
            <div className="flex items-center gap-3"><div className="flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-100 text-cyan-900"><ShieldCheck className="h-5 w-5" /></div><div><p className="text-xs font-bold uppercase tracking-wider text-cyan-800">With EduTrack</p><h3 className="text-xl font-black text-slate-950">A more organised school</h3></div></div>
            <ul className="mt-7 space-y-4">{edutrackOutcomes.map((item) => <li key={item} className="flex gap-3 text-sm leading-6 text-slate-700"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />{item}</li>)}</ul>
            <p className="mt-7 rounded-xl border border-cyan-100 bg-white/80 p-4 text-sm leading-6 text-cyan-950">Your team can spend less energy coordinating records and more energy supporting teaching, learning and school operations.</p>
          </article>
        </div>
        <p className="mt-4 text-center text-xs text-slate-500">This is a practical workflow comparison, not a claim of guaranteed financial savings or a measured result for every school.</p>
      </section>

      <section id="features" className="border-y border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-24">
          <SectionHeading eyebrow="ONE PLATFORM" title="The tools your school needs, working together" description="From the school office to the classroom and home, EduTrack helps keep essential information within reach." />
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{features.map((feature) => { const Icon = feature.icon; return <article key={feature.title} className="rounded-2xl border border-slate-200 bg-slate-50 p-6 transition hover:-translate-y-1 hover:border-cyan-300 hover:bg-white hover:shadow-md"><div className="flex h-12 w-12 items-center justify-center rounded-xl bg-cyan-100 text-cyan-900"><Icon className="h-6 w-6" /></div><h3 className="mt-5 font-bold text-slate-950">{feature.title}</h3><p className="mt-2 text-sm leading-7 text-slate-600">{feature.description}</p></article>; })}</div>
          <div className="mt-9 text-center"><Link href="/onboarding" className="inline-flex items-center gap-2 rounded-xl bg-cyan-700 px-7 py-4 font-bold text-white transition hover:bg-cyan-800">Bring your school together <ArrowRight className="h-5 w-5" /></Link></div>
        </div>
      </section>

      <section id="how-it-works" className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-24">
        <SectionHeading eyebrow="A GUIDED START" title="You do not have to figure it out alone" description="EduTrack takes you through a clear setup journey, one step at a time." />
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          <JourneyStep number="01" icon={School} title="Create your school" text="Add your school identity and administrator details." />
          <JourneyStep number="02" icon={CreditCard} title="Use the platform" text="Your school can use EduTrack without a platform subscription. Report-card generation and export are billed separately each term." />
          <JourneyStep number="03" icon={Smartphone} title="Pay for report cards" text="Choose Pay Now or Pay at End of Term for each academic term. Payment unlocks full report-card generation and export." />
        </div>
        <div className="mt-8 rounded-2xl bg-slate-950 px-6 py-7 text-center text-white sm:px-10"><p className="text-lg font-bold">Need a hand? Our team is here to guide you.</p><p className="mt-2 text-sm text-slate-300">Start online or reach out before you register.</p><WhatsAppLink className="mt-5 inline-flex items-center gap-2 font-bold text-cyan-300 hover:text-white"><MessageCircle className="h-5 w-5" /> Chat with EduTrack support <ArrowRight className="h-4 w-4" /></WhatsAppLink></div>
      </section>

      <PricingSection />

      <section id="faq" className="mx-auto max-w-4xl px-5 py-20 sm:px-8 lg:py-24">
        <SectionHeading eyebrow="FAQ" title="Questions before you begin?" description="A few quick answers to help your school make a confident start." />
        <div className="mt-9 space-y-3">{faqs.map((faq, index) => <details key={faq.question} open={index === 0} className="group rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-slate-900 [&::-webkit-details-marker]:hidden">{faq.question}<ChevronDown className="h-5 w-5 shrink-0 text-slate-500 transition group-open:rotate-180" /></summary><p className="mt-4 text-sm leading-7 text-slate-600">{faq.answer}</p></details>)}</div>
      </section>

      <section className="bg-gradient-to-r from-cyan-800 to-blue-900 text-white"><div className="mx-auto flex max-w-7xl flex-col gap-7 px-5 py-14 sm:px-8 md:flex-row md:items-center md:justify-between lg:py-16"><div className="max-w-2xl"><h2 className="text-3xl font-black leading-tight sm:text-4xl">Your school has important work to do. Let EduTrack help organise it.</h2><p className="mt-3 leading-7 text-cyan-50">Create your school account and start using EduTrack. Report-card generation and export are billed separately each academic term.</p></div><div className="flex shrink-0 flex-col gap-3 sm:flex-row"><Link href="/onboarding" className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-6 py-4 font-bold text-cyan-900 transition hover:bg-cyan-50">Start onboarding <ArrowRight className="h-5 w-5" /></Link><WhatsAppLink className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/30 px-6 py-4 font-bold text-white transition hover:bg-white/10"><MessageCircle className="h-5 w-5" /> WhatsApp support</WhatsAppLink></div></div></section>
      <Footer />
    </main>
  );
}

function SchoolCommunitySection() {
  const [snapshot, setSnapshot] = useState<PublicTrustSnapshot | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${PUBLIC_API_BASE}/public/trust`, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    })
      .then((response) => {
        if (!response.ok) throw new Error("Could not load school community");
        return response.json();
      })
      .then((payload) => {
        const data = payload?.data;
        if (data && Array.isArray(data.schools)) {
          setSnapshot({
            activeSchoolCount: Number(data.activeSchoolCount) || 0,
            schools: data.schools,
          });
        }
      })
      .catch(() => {
        // The public homepage remains usable if the API is temporarily unavailable.
      });
    return () => controller.abort();
  }, []);

  const schools = snapshot?.schools ?? [];

  return (
    <section className="border-y border-slate-200 bg-gradient-to-b from-white to-slate-50">
      <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:py-20">
        <SectionHeading
          eyebrow="THE EDUTRACK SCHOOL COMMUNITY"
          title="Real schools. One connected platform."
          description="Explore schools with an active EduTrack workspace. School names and logos are loaded from current school records—not sample customer lists."
        />
        <div className="mx-auto mt-8 max-w-3xl rounded-3xl border border-cyan-100 bg-white p-6 text-center shadow-sm">
          <p className="text-sm font-semibold uppercase tracking-wider text-cyan-800">Active school spaces</p>
          <p className="mt-2 text-5xl font-black tracking-tight text-slate-950">
            {snapshot ? snapshot.activeSchoolCount.toLocaleString("en-NG") : "—"}
          </p>
          <p className="mt-2 text-sm text-slate-600">Schools currently using EduTrack.</p>
        </div>
        {schools.length > 0 ? (
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {schools.map((school) => (
              <article key={school.slug} className="flex min-w-0 items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-100 bg-slate-50 p-2">
                  {school.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={school.logoUrl} alt={`${school.schoolName} logo`} loading="lazy" className="h-full w-full object-contain" />
                  ) : (
                    <School className="h-8 w-8 text-cyan-700" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0">
                  <h3 className="break-words font-bold text-slate-950">{school.schoolName}</h3>
                  {school.principalName && <p className="mt-1 text-sm text-slate-600">School leader: {school.principalName}</p>}
                  {school.location && <p className="mt-1 line-clamp-2 text-xs text-slate-500">{school.location}</p>}
                  <Link href={`/school/${encodeURIComponent(school.slug)}`} className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-cyan-800 hover:text-cyan-950">
                    View school portal <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p className="mt-8 text-center text-sm text-slate-500">
            {snapshot ? "New schools can join the EduTrack community today." : "School community details will appear here when the service is available."}
          </p>
        )}
        <div className="mt-10 rounded-3xl bg-slate-950 px-6 py-8 text-center text-white sm:px-10">
          <p className="text-xl font-black">Your school could be next.</p>
          <p className="mx-auto mt-2 max-w-2xl text-sm leading-7 text-slate-300">Create your school account and use the platform. Report-card generation and export are billed separately by academic term.</p>
          <Link href="/onboarding" className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-300 px-6 py-3.5 font-bold text-slate-950 transition hover:bg-cyan-200">
            Create school account <ArrowRight className="h-5 w-5" />
          </Link>
        </div>
      </div>
    </section>
  );
}

const reportCardPricingTiers = [
  { min: 1, max: 49, amount: 15000, name: "Starter" },
  { min: 50, max: 100, amount: 20000, name: "Basic" },
  { min: 101, max: 200, amount: 27000, name: "Growth" },
  { min: 201, max: 350, amount: 40000, name: "Standard" },
  { min: 351, max: 500, amount: 60000, name: "Premium" },
  { min: 501, max: 750, amount: 80000, name: "Large" },
  { min: 751, max: 1000, amount: 100000, name: "Enterprise" },
  { min: 1001, max: 1500, amount: 130000, name: "Enterprise Plus" },
  { min: 1501, max: 2000, amount: 160000, name: "Enterprise Max" },
];

function formatNaira(amount: number) {
  return `₦${amount.toLocaleString("en-NG")}`;
}

function PricingSection() {
  const [studentCount, setStudentCount] = useState(85);
  const selectedTier = reportCardPricingTiers.find((tier) => studentCount >= tier.min && studentCount <= tier.max);
  return (
    <section id="pricing" className="border-y border-slate-200 bg-gradient-to-b from-white to-slate-50">
      <div className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-24">
        <SectionHeading
          eyebrow="SIMPLE, TRANSPARENT BILLING"
          title="Use EduTrack for free. Pay only for report cards."
          description="Core school-management tools are available without a platform subscription. When you are ready to generate and export report cards, pay once for the academic term based on your active student enrolment."
        />

        <div className="mx-auto mt-9 grid max-w-4xl gap-3 sm:grid-cols-3">
          {[
            { icon: Users, title: "Student records", detail: "Manage your school roster" },
            { icon: Layers3, title: "Classes and subjects", detail: "Organise academic records" },
            { icon: ShieldCheck, title: "Staff and parent access", detail: "Connect your school community" },
          ].map((item) => {
            const Icon = item.icon;
            return <div key={item.title} className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700"><Icon className="h-5 w-5" /></div>
              <div><p className="font-bold text-slate-900">{item.title}</p><p className="text-xs text-slate-500">{item.detail}</p></div>
            </div>;
          })}
        </div>

        <div className="mx-auto mt-10 max-w-4xl rounded-3xl border border-cyan-200 bg-white p-5 shadow-xl shadow-cyan-900/5 sm:p-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div><p className="text-sm font-bold uppercase tracking-wider text-cyan-800">Interactive rate estimator</p><h3 className="mt-1 text-xl font-black text-slate-950 sm:text-2xl">Estimate your termly report-card fee</h3></div>
            <span className="w-fit rounded-full border border-cyan-200 bg-cyan-50 px-4 py-2 text-sm font-bold text-cyan-900">Billed per academic term</span>
          </div>
          <div className="mt-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label htmlFor="edutrack-student-count" className="text-sm font-semibold text-slate-700">Active student population</label>
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-2xl font-black tabular-nums text-slate-950">{studentCount.toLocaleString("en-NG")} <span className="text-sm font-medium text-slate-500">students</span></div>
            </div>
            <input id="edutrack-student-count" type="range" min="1" max="2000" step="1" value={studentCount} onChange={(event) => setStudentCount(Number(event.target.value))} className="mt-5 w-full cursor-pointer accent-cyan-700" />
            <div className="mt-1 flex justify-between text-xs text-slate-400"><span>1 student</span><span>2,000 students</span></div>
          </div>
          <div className="mt-6 rounded-2xl bg-slate-950 p-5 text-white sm:p-6">
            {selectedTier ? <>
              <p className="text-sm font-semibold text-cyan-200">Recommended tier: {selectedTier.name} ({selectedTier.min.toLocaleString("en-NG")}–{selectedTier.max.toLocaleString("en-NG")} students)</p>
              <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-slate-300">Your report-card rate</p>
              <p className="mt-1 text-4xl font-black tracking-tight text-white sm:text-5xl">{formatNaira(selectedTier.amount)}</p>
              <p className="mt-2 text-sm text-slate-300">One payment for this academic term. No monthly or annual platform subscription.</p>
            </> : <><p className="text-lg font-bold">Custom pricing</p><p className="mt-2 text-sm text-slate-300">Contact our team for schools above 2,000 students.</p></>}
            <div className="mt-5 flex flex-col gap-3 sm:flex-row">
              <Link href="/onboarding" className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-400 px-5 py-3.5 font-bold text-slate-950 transition hover:brightness-105">Register your school <ArrowRight className="h-4 w-4" /></Link>
              <WhatsAppLink className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-white/20 px-5 py-3.5 text-center font-semibold text-white transition hover:bg-white/10"><MessageCircle className="h-4 w-4" /> Ask about pricing</WhatsAppLink>
            </div>
          </div>
        </div>

        <div className="mt-12">
          <div className="mx-auto max-w-3xl text-center"><h3 className="text-2xl font-black text-slate-950">Report-card rates by student population</h3><p className="mt-2 text-sm leading-6 text-slate-600">These are EduTrack’s current termly prices. The final invoice uses the school’s active student enrolment.</p></div>
          <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {reportCardPricingTiers.map((tier) => {
              const active = selectedTier?.name === tier.name;
              return <article key={tier.name} className={`rounded-2xl border bg-white p-5 shadow-sm transition ${active ? "border-cyan-500 ring-2 ring-cyan-100" : "border-slate-200"}`}>
                <div className="flex items-start justify-between gap-2"><h4 className="text-lg font-black text-slate-950">{tier.name}</h4>{active && <span className="rounded-full bg-cyan-50 px-2.5 py-1 text-[11px] font-bold text-cyan-800">Selected</span>}</div>
                <p className="mt-1 text-sm font-semibold text-indigo-700">{tier.min.toLocaleString("en-NG")}–{tier.max.toLocaleString("en-NG")} students</p>
                <div className="my-4 border-t border-slate-100" />
                <p className="text-2xl font-black tracking-tight text-slate-950">{formatNaira(tier.amount)} <span className="text-sm font-semibold text-slate-500">/ term</span></p>
                <Link href="/onboarding" className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-3 text-sm font-bold text-slate-800 transition hover:border-cyan-400 hover:bg-cyan-50">Register your school <ArrowRight className="h-4 w-4" /></Link>
              </article>;
            })}
          </div>
        </div>

        <div className="mx-auto mt-9 max-w-4xl rounded-2xl border border-emerald-200 bg-emerald-50 p-5 sm:p-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" /><div><p className="font-bold text-emerald-950">Experience EduTrack before paying for report cards</p><p className="mt-1 text-sm leading-7 text-emerald-900">Create your school account and use the platform. For each term, choose Pay Now or Pay at End of Term when preparing report cards. Full report-card generation and export unlock after payment is confirmed. Pay at End of Term is a deferred invoice—not an automatic debit.</p></div></div>
        </div>
        <p className="mt-6 text-center text-xs leading-6 text-slate-500">School-fee collections are separate from EduTrack report-card billing. Group-managed schools continue under their existing group billing arrangement.</p>
      </div>
    </section>
  );
}

function Header() {
  return <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur"><div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-5 py-4 sm:px-8"><Link href="/" aria-label="EduTrack home" className="flex shrink-0 items-center"><img src="/branding/edutrack-wordmark.svg" alt="EduTrack by Globstand — Smart School Management" width="220" height="62" className="h-10 w-auto object-contain sm:h-12" /></Link><nav className="hidden items-center gap-5 lg:flex"><a href="#features" className="text-sm text-slate-600 hover:text-cyan-800">Features</a><a href="#how-it-works" className="text-sm text-slate-600 hover:text-cyan-800">How it works</a><a href="#pricing" className="text-sm text-slate-600 hover:text-cyan-800">Pricing</a><a href="#faq" className="text-sm text-slate-600 hover:text-cyan-800">FAQ</a></nav><div className="flex items-center gap-2"><Link href="/login" className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100">Login</Link><Link href="/onboarding" className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-700 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-cyan-800">Start <ArrowRight className="h-4 w-4" /></Link></div></div></header>;
}

function Benefit({ icon: Icon, title, text }: { icon: React.ElementType; title: string; text: string }) {
  return <div className="flex gap-4"><div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-cyan-50 text-cyan-800"><Icon className="h-5 w-5" /></div><div><h2 className="font-bold text-slate-900">{title}</h2><p className="mt-1 text-sm leading-6 text-slate-600">{text}</p></div></div>;
}

function JourneyStep({ number, icon: Icon, title, text }: { number: string; icon: React.ElementType; title: string; text: string }) {
  return <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"><div className="flex items-center justify-between"><div className="flex h-12 w-12 items-center justify-center rounded-xl bg-cyan-100 text-cyan-900"><Icon className="h-6 w-6" /></div><span className="text-sm font-black text-cyan-800">{number}</span></div><h3 className="mt-5 text-lg font-bold text-slate-950">{title}</h3><p className="mt-2 text-sm leading-7 text-slate-600">{text}</p></article>;
}

function DashboardPreview() {
  const items = [{ icon: Users, title: "Student records", detail: "Profiles, classes and parent details" }, { icon: BookOpen, title: "Results & report cards", detail: "Scores, grades and performance" }, { icon: Wallet, title: "Fees & payments", detail: "Balances, receipts and history" }, { icon: HeartHandshake, title: "Parent access", detail: "School information and updates" }];
  return <div className="mx-auto w-full max-w-xl"><div className="rounded-3xl border border-white/15 bg-white p-4 text-slate-800 shadow-2xl sm:p-6"><div className="flex items-center gap-3 border-b border-slate-100 pb-5"><div className="flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-100 text-cyan-800"><School className="h-6 w-6" /></div><div><h2 className="font-bold text-slate-950">Your school at a glance</h2><p className="text-sm text-slate-500">Illustrative EduTrack workspace</p></div><span className="ml-auto rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">Connected</span></div><div className="mt-5 grid grid-cols-2 gap-3"><div className="rounded-xl bg-cyan-50 p-4"><Users className="h-5 w-5 text-cyan-800" /><p className="mt-3 text-sm text-slate-600">School records</p><p className="mt-1 font-bold text-slate-950">Organised</p></div><div className="rounded-xl bg-blue-50 p-4"><BarChart3 className="h-5 w-5 text-blue-800" /><p className="mt-3 text-sm text-slate-600">Key workflows</p><p className="mt-1 font-bold text-slate-950">In one place</p></div></div><div className="mt-5 space-y-3">{items.map((item) => { const Icon = item.icon; return <div key={item.title} className="flex items-center gap-3 rounded-xl border border-slate-200 p-3"><div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-cyan-800"><Icon className="h-5 w-5" /></div><div className="min-w-0 flex-1"><p className="text-sm font-semibold text-slate-900">{item.title}</p><p className="mt-0.5 text-xs text-slate-500">{item.detail}</p></div><CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" /></div>; })}</div><p className="mt-4 text-center text-xs text-slate-500">Illustrative preview, not live school data.</p></div></div>;
}

function SectionHeading({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return <div className="mx-auto max-w-3xl text-center"><p className="text-sm font-bold uppercase tracking-widest text-cyan-800">{eyebrow}</p><h2 className="mt-3 text-3xl font-black leading-tight tracking-tight text-slate-950 sm:text-4xl">{title}</h2><p className="mt-4 text-base leading-7 text-slate-600">{description}</p></div>;
}

function Footer() {
  return <footer className="border-t border-slate-200 bg-white"><div className="mx-auto max-w-7xl px-5 py-10 sm:px-8"><div className="flex flex-col gap-8 sm:flex-row sm:items-start sm:justify-between"><div className="max-w-md"><Link href="/" className="inline-flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-700 font-black text-white">ET</div><span className="text-xl font-black text-slate-950">EduTrack</span></Link><p className="mt-4 text-sm leading-7 text-slate-600">Helping schools organise student records, academic reporting, fees and parent access in one platform.</p></div><div><h3 className="font-bold text-slate-900">Quick links</h3><div className="mt-3 flex flex-col gap-3 text-sm text-slate-600"><Link href="/onboarding" className="hover:text-cyan-800">Get started</Link><Link href="/login" className="hover:text-cyan-800">Login</Link><Link href="/delete-account" className="hover:text-cyan-800">Account deletion</Link><a href="#features" className="hover:text-cyan-800">Features</a><a href="#pricing" className="hover:text-cyan-800">Pricing</a></div></div><div><h3 className="font-bold text-slate-900">Need help?</h3><p className="mt-3 text-sm text-slate-600">WhatsApp support</p><WhatsAppLink className="mt-2 inline-flex items-center gap-2 font-semibold text-emerald-700 hover:text-emerald-800"><MessageCircle className="h-5 w-5" />+234 706 560 2624</WhatsAppLink></div></div><div className="mt-8 border-t border-slate-200 pt-5 text-sm text-slate-500">© {new Date().getFullYear()} EduTrack. All rights reserved.</div></div></footer>;
}
