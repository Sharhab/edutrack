"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import ChangePasswordForm from "../../../components/settings/ChangePasswordForm";
import { useAuth } from "../../../components/providers/AuthProvider";

export default function ForcePasswordChangePage() {
  const router = useRouter();
  const { user, token, hydrated } = useAuth();

  useEffect(() => {
    if (!hydrated) return;
    if (!token || !user) {
      router.replace("/login");
      return;
    }
    if (!user.mustChangePassword) {
      router.replace("/" + (user.role === "super_admin" ? "super-admin" : user.role.replace("_", "-")));
    }
  }, [hydrated, token, user, router]);

  if (!hydrated || !token || !user || !user.mustChangePassword) {
    return <main className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-300">Loading secure account settings…</main>;
  }

  return (
    <main className="min-h-screen bg-slate-950 px-4 py-12 text-white">
      <section className="mx-auto max-w-2xl rounded-2xl border border-white/10 bg-slate-900 p-6 shadow-2xl sm:p-10">
        <p className="text-sm font-bold uppercase tracking-widest text-cyan-400">EduTrack account security</p>
        <h1 className="mt-3 text-2xl font-bold sm:text-3xl">Change your temporary password</h1>
        <p className="mt-3 mb-8 text-sm leading-6 text-slate-300">Your administrator issued a temporary password. Choose a new private password before continuing to your workspace.</p>
        <ChangePasswordForm />
      </section>
    </main>
  );
}
