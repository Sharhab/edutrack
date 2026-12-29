"use client";

import Link from "next/link";
import { ArrowLeft, MessageCircle, ShieldCheck, UserRoundX } from "lucide-react";

const requestUrl = `https://wa.me/2347065602624?text=${encodeURIComponent(
  "Hello EduTrack Support, I would like to request deletion of an EduTrack account. Please guide me through the verification process."
)}`;

export default function AccountDeletionPage() {
  return (
    <main className="min-h-screen bg-slate-50 px-5 py-12 text-slate-800 sm:py-16">
      <div className="mx-auto max-w-3xl">
        <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-cyan-800 hover:text-cyan-950">
          <ArrowLeft className="h-4 w-4" /> Back to EduTrack
        </Link>

        <article className="mt-7 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <header className="bg-gradient-to-br from-slate-950 via-cyan-950 to-blue-950 px-6 py-10 text-white sm:px-10">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 text-cyan-200">
              <UserRoundX className="h-7 w-7" />
            </div>
            <p className="mt-6 text-sm font-bold uppercase tracking-widest text-cyan-200">Privacy and account controls</p>
            <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">Request account deletion</h1>
            <p className="mt-4 max-w-2xl leading-7 text-slate-200">
              This page explains how EduTrack account holders, parents and authorised guardians can request deletion of an account and its associated personal data.
            </p>
          </header>

          <div className="space-y-8 px-6 py-8 sm:px-10 sm:py-10">
            <section>
              <h2 className="text-xl font-bold text-slate-950">How EduTrack accounts are created</h2>
              <p className="mt-3 leading-7 text-slate-600">
                EduTrack accounts are created and managed by the school’s authorised administrator. Students, parents and staff do not create accounts through public self-registration. For this reason, start your deletion request with your school administrator, who can verify your identity and the account associated with the school.
              </p>
            </section>

            <section>
              <h2 className="text-xl font-bold text-slate-950">How to request deletion</h2>
              <ol className="mt-4 list-decimal space-y-3 pl-5 leading-7 text-slate-600">
                <li>Contact your school administrator and ask them to delete or deactivate your EduTrack account.</li>
                <li>If you cannot reach the school, or need help with a request, contact EduTrack Support using the button below.</li>
                <li>Tell us the school name, your account username or admission number, and your relationship to the account (for example, student, parent or staff member). Do not send your password.</li>
                <li>We or the school may ask for reasonable information to verify that you are authorised to make the request. For a child’s account, a parent or legal guardian should make or assist with the request through the school.</li>
              </ol>
              <a href={requestUrl} target="_blank" rel="noopener noreferrer" className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-4 font-bold text-white transition hover:bg-emerald-700 sm:w-auto">
                <MessageCircle className="h-5 w-5" /> Contact EduTrack Support on WhatsApp
              </a>
              <p className="mt-3 text-xs leading-6 text-slate-500">WhatsApp support: +234 706 560 2624</p>
            </section>

            <section>
              <h2 className="text-xl font-bold text-slate-950">What happens after a request?</h2>
              <p className="mt-3 leading-7 text-slate-600">
                The school or EduTrack Support will review the request and verify the requester’s authority before taking action. Where the school manages the account, the school administrator may need to complete the account deletion. Personal data associated with the account will be deleted when applicable, subject to legitimate operational, security, dispute-resolution and legal record-retention requirements. Data that must be retained will be restricted and kept only as required.
              </p>
            </section>

            <section className="rounded-2xl border border-cyan-100 bg-cyan-50 p-5">
              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-1 h-5 w-5 shrink-0 text-cyan-800" />
                <div>
                  <h2 className="font-bold text-cyan-950">Need help?</h2>
                  <p className="mt-1 text-sm leading-7 text-cyan-900">
                    If you are a student or parent, your school is normally the first point of contact because it created and manages your account. EduTrack Support can help route your request if needed.
                  </p>
                </div>
              </div>
            </section>

            <p className="border-t border-slate-200 pt-5 text-xs leading-6 text-slate-500">
              EduTrack by Globstand Technologies. This page is available publicly so account holders can find the deletion-request process without signing in.
            </p>
          </div>
        </article>
      </div>
    </main>
  );
}
