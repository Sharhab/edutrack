"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, LogOut, Menu } from "lucide-react";
import { useAuth } from "../../components/providers/AuthProvider";
import { useTenant } from "../../components/tenant/TenantProvider";
import { returnToHomeSchool } from "../../lib/school-groups";

type HeaderProps = {
  title: string;
  subtitle: string;
  onMenuToggle?: () => void;
};

type ActiveGroupBranch = {
  groupId: string;
  branchId: string;
  branchName: string;
};

function formatRole(role?: string) {
  if (!role) return "User";
  return role.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function Header({ title, subtitle, onMenuToggle }: HeaderProps) {
  const { user, logout, setSession } = useAuth();
  const { tenant } = useTenant();
  const [logoFailed, setLogoFailed] = useState(false);
  const [activeBranch, setActiveBranch] = useState<ActiveGroupBranch | null>(null);
  const [returningHome, setReturningHome] = useState(false);
  const [returnError, setReturnError] = useState("");

  const logoUrl = tenant?.logoUrl?.trim() || "";
  const hasLogo = Boolean(logoUrl) && !logoFailed;

  useEffect(() => setLogoFailed(false), [logoUrl]);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem("edutrack-active-group-branch");
      const parsed = saved ? JSON.parse(saved) : null;
      setActiveBranch(
        parsed && typeof parsed.groupId === "string" &&
        typeof parsed.branchId === "string" &&
        typeof parsed.branchName === "string" ? parsed : null
      );
    } catch {
      sessionStorage.removeItem("edutrack-active-group-branch");
      setActiveBranch(null);
    }
  }, []);

  const userName =
    user?.name ||
    `${user?.firstName ?? ""} ${user?.lastName ?? ""}`.trim() ||
    "User";

  async function handleReturnToMainAccount() {
    if (!activeBranch || !user || returningHome) return;
    setReturningHome(true);
    setReturnError("");
    try {
      const result = await returnToHomeSchool(activeBranch.groupId);
      setSession(result.token, user);
      sessionStorage.removeItem("edutrack-active-group-branch");
      setActiveBranch(null);
      window.location.assign("/school-admin");
    } catch (error: any) {
      setReturnError(
        error?.response?.data?.message ||
        error?.message ||
        "Could not return to your main school account. Please try again."
      );
    } finally {
      setReturningHome(false);
    }
  }

  return (
    <header className="card mb-6 flex w-full min-w-0 flex-col items-stretch gap-3 px-3 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-5 print:hidden">
      <div className="flex w-full min-w-0 flex-1 items-center gap-3 sm:gap-4">
        <button
          type="button"
          onClick={onMenuToggle}
          aria-label="Open navigation menu"
          className="shrink-0 rounded-2xl border border-white/10 bg-white/5 p-2 text-slate-300 lg:hidden"
        >
          <Menu size={18} />
        </button>

        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-slate-900 sm:h-14 sm:w-14">
          {hasLogo ? (
            <img
              key={logoUrl}
              src={logoUrl}
              alt={`${tenant?.schoolName || "School"} logo`}
              className="h-full w-full object-contain"
              onError={() => setLogoFailed(true)}
            />
          ) : (
            <div
              className="flex h-full w-full items-center justify-center text-2xl"
              style={{ backgroundColor: tenant?.themeColor || "#06b6d4" }}
              aria-label="School logo placeholder"
            >
              🏫
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <h2 className="line-clamp-2 break-normal text-base font-bold leading-snug text-white [overflow-wrap:normal] sm:text-lg">
            {tenant?.schoolName || "EduTrack"}
          </h2>
          <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
            {tenant?.currentSession && <span>{tenant.currentSession}</span>}
            {tenant?.currentSession && tenant?.currentTerm && <span aria-hidden="true">•</span>}
            {tenant?.currentTerm && <span>{tenant.currentTerm}</span>}
          </div>
          {tenant?.principalName && (
            <p className="mt-1 truncate text-xs text-cyan-300">
              Principal: {tenant.principalName}
            </p>
          )}
        </div>

        <div className="ml-2 hidden min-w-0 border-l border-white/10 pl-3 lg:block xl:ml-5 xl:pl-5">
          <h1 className="text-lg font-bold text-white">{title}</h1>
          <p className="text-xs text-slate-400">{subtitle}</p>
        </div>
      </div>

      <div className="flex w-full min-w-0 flex-wrap items-center justify-between gap-2 sm:w-auto sm:shrink-0 sm:justify-end sm:gap-3">
        {activeBranch && (
          <div className="flex min-w-0 flex-col items-start gap-1 sm:items-end">
            <button
              type="button"
              onClick={handleReturnToMainAccount}
              disabled={returningHome}
              className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-cyan-400/30 bg-cyan-500/10 px-3 py-2 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/20 disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
            >
              <ArrowLeft size={16} />
              {returningHome ? "Returning…" : "Main account"}
            </button>
            {returnError && (
              <p role="alert" className="max-w-56 text-left text-[11px] text-red-300 sm:text-right">
                {returnError}
              </p>
            )}
          </div>
        )}

        <div className="hidden text-right sm:block">
          <p className="text-sm font-semibold text-white">{userName}</p>
          <p className="text-xs uppercase tracking-wide text-cyan-300">{formatRole(user?.role)}</p>
          {user?.email && <p className="max-w-40 truncate text-[11px] text-slate-500">{user.email}</p>}
        </div>

        <button
          type="button"
          onClick={logout}
          aria-label="Log out"
          className="shrink-0 rounded-2xl border border-white/10 bg-white/5 p-3 text-slate-300 transition hover:bg-white/10 hover:text-white"
        >
          <LogOut size={18} />
        </button>
      </div>
    </header>
  );
}
