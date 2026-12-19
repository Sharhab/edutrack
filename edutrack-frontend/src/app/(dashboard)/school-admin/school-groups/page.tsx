"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "../../../../components/providers/AuthProvider";
import { Building2, CreditCard, Plus, RefreshCw, Users } from "lucide-react";
import {
  BillingCycle, GroupBillingQuote, GroupBranch, SchoolGroup,
  createGroupBranch, createSchoolGroup, getGroupBillingQuote,
  initializeGroupCheckout, listGroupBranches, listMySchoolGroups, verifyGroupCheckout,
  switchToGroupBranch, returnToHomeSchool,
} from "../../../../lib/school-groups";

const money = (amount: number | null) => amount == null
  ? "Custom pricing"
  : new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 }).format(amount);

export default function SchoolGroupsPage() {
  const [groups, setGroups] = useState<Array<{ group: SchoolGroup; role: string; branchIds: string[] }>>([]);
  const [selectedId, setSelectedId] = useState("");
  const [branches, setBranches] = useState<GroupBranch[]>([]);
  const [quote, setQuote] = useState<GroupBillingQuote | null>(null);
  const [cycle, setCycle] = useState<BillingCycle>("termly");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [activeBranch, setActiveBranch] = useState<{ groupId: string; branchId: string; branchName: string } | null>(null);
  const { user, setSession } = useAuth();
  const [groupName, setGroupName] = useState("");
  const [groupSlug, setGroupSlug] = useState("");
  const [branchForm, setBranchForm] = useState({
    name: "", slug: "", email: "", phone: "", address: "", principalName: "",
    declaredStudentCount: "0", adminFirstName: "", adminLastName: "", adminEmail: "", adminPassword: "",
  });

  const selected = useMemo(() => groups.find((item) => (item.group.id || item.group._id) === selectedId), [groups, selectedId]);
  const canManage = selected?.role === "owner" || selected?.role === "group_admin";

  const refresh = useCallback(async (groupId?: string) => {
    setLoading(true); setError("");
    try {
      const mine = await listMySchoolGroups();
      setGroups(mine);
      const nextId = groupId || selectedId || (mine[0]?.group.id || mine[0]?.group._id || "");
      setSelectedId(nextId);
      if (nextId) {
        const [branchRows, billingQuote] = await Promise.all([
          listGroupBranches(nextId),
          getGroupBillingQuote(nextId, cycle).catch(() => null),
        ]);
        setBranches(branchRows);
        setQuote(billingQuote);
      } else {
        setBranches([]); setQuote(null);
      }
    } catch (e: any) {
      setError(e?.response?.data?.message || "Unable to load school groups.");
    } finally { setLoading(false); }
  }, [selectedId, cycle]);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem("edutrack-active-group-branch");
      if (saved) setActiveBranch(JSON.parse(saved));
    } catch { sessionStorage.removeItem("edutrack-active-group-branch"); }
    void refresh();
  }, []);


  useEffect(() => {
    if (!selectedId) return;
    getGroupBillingQuote(selectedId, cycle).then(setQuote).catch(() => setQuote(null));
  }, [selectedId, cycle]);
  useEffect(() => {
    if (!selectedId || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const reference = params.get("reference") || params.get("trxref");
    if (!reference) return;

    let active = true;
    verifyGroupCheckout(selectedId, reference)
      .then(() => {
        if (!active) return;
        setNotice("Group payment verified. Subscription status is being refreshed.");
        void refresh(selectedId);
      })
      .catch((e: any) => {
        if (!active) return;
        setError(e?.response?.data?.message || "Payment verification is pending. Refresh this page to check again.");
      })
      .finally(() => {
        params.delete("reference");
        params.delete("trxref");
        const query = params.toString();
        window.history.replaceState({}, "", window.location.pathname + (query ? "?" + query : ""));
      });

    return () => { active = false; };
  }, [selectedId, refresh]);

  async function submitGroup(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const created = await createSchoolGroup({
        name: groupName.trim(), slug: groupSlug.trim() || undefined,
        sharedBranding: { name: groupName.trim() },
      });
      setGroupName(""); setGroupSlug("");
      setNotice("School group created. Your existing school was not moved into the group.");
      await refresh(created.id || created._id);
    } catch (e: any) { setError(e?.response?.data?.message || "Could not create the group."); }
    finally { setBusy(false); }
  }

  async function submitBranch(event: FormEvent) {
    event.preventDefault(); if (!selectedId) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await createGroupBranch(selectedId, {
        ...branchForm, declaredStudentCount: Number(branchForm.declaredStudentCount || 0),
      });
      setNotice(`Branch created. Administrator: ${result.administrator.email}. Branch access remains locked until group billing is active.`);
      setBranchForm({ name: "", slug: "", email: "", phone: "", address: "", principalName: "", declaredStudentCount: "0", adminFirstName: "", adminLastName: "", adminEmail: "", adminPassword: "" });
      await refresh(selectedId);
    } catch (e: any) { setError(e?.response?.data?.message || "Could not create the branch."); }
    finally { setBusy(false); }
  }

  async function switchBranch(branch: GroupBranch) {
    if (!selectedId || !user) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await switchToGroupBranch(selectedId, branch._id);
      setSession(result.token, user);
      const nextContext = { groupId: result.context.groupId, branchId: result.context.branchId, branchName: result.context.branchName };
      setActiveBranch(nextContext);
      sessionStorage.setItem("edutrack-active-group-branch", JSON.stringify(nextContext));
      window.location.assign("/school-admin");
    } catch (e: any) { setError(e?.response?.data?.message || e?.message || "Could not switch to this branch."); }
    finally { setBusy(false); }
  }

  async function goHome() {
    if (!activeBranch || !user) return;
    setBusy(true); setError("");
    try {
      const result = await returnToHomeSchool(activeBranch.groupId);
      setSession(result.token, user);
      setActiveBranch(null);
      sessionStorage.removeItem("edutrack-active-group-branch");
      window.location.assign("/school-admin");
    } catch (e: any) { setError(e?.response?.data?.message || e?.message || "Could not return to your original school."); }
    finally { setBusy(false); }
  }

  async function checkout() {
    if (!selectedId || !quote?.supported || !quote.amount) return;
    setBusy(true); setError("");
    try {
      const result = await initializeGroupCheckout(selectedId, cycle);
      window.location.assign(result.authorizationUrl);
    } catch (e: any) { setError(e?.response?.data?.message || "Could not initialize group checkout."); setBusy(false); }
  }

  if (loading) return <div className="p-6 text-sm text-slate-500">Loading school groups…</div>;

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div>
        <h1 className="text-2xl font-bold text-white">School Groups & Branches</h1>
        <p className="mt-1 text-sm text-slate-300">Manage separate school branches under one group subscription.</p>
      </div>
      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      {notice && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-sm">
        <h2 className="mb-3 flex items-center gap-2 font-semibold text-slate-900"><Plus size={18}/> Create a school group</h2>
        <form onSubmit={submitGroup} className="grid gap-3 md:grid-cols-[1fr_1fr_auto]">
          <input required minLength={2} maxLength={160} value={groupName} onChange={(e) => setGroupName(e.target.value)} placeholder="Group name" className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:border-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-100"/>
          <input value={groupSlug} onChange={(e) => setGroupSlug(e.target.value)} placeholder="Group portal ID (optional)" className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:border-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-100"/>
          <button disabled={busy || !groupName.trim()} className="rounded-lg bg-cyan-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Create group</button>
        </form>
        <p className="mt-2 text-xs text-slate-500">Creating a group does not move or alter your current school or its subscription.</p>
      </section>

      {groups.length > 0 && <>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="font-semibold">Your school groups</h2><p className="text-sm text-slate-500">Select a group to manage its branches and billing.</p></div>
            <button onClick={() => void refresh(selectedId)} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"><RefreshCw size={15}/> Refresh</button>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {groups.map(({ group }) => {
              const id = group.id || group._id || "";
              return <button key={id} onClick={() => { setSelectedId(id); void refresh(id); }} className={`rounded-lg border px-4 py-2 text-sm ${selectedId === id ? "border-cyan-600 bg-cyan-50 text-cyan-800" : "border-slate-200"}`}>{group.name}</button>;
            })}
          </div>
        </section>

        {selected && <>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2"><Building2 size={19}/><h2 className="font-semibold">{selected.group.name} branches</h2></div>
            {activeBranch && <p className="mt-3 rounded-lg bg-cyan-50 p-3 text-sm text-cyan-900">Active branch context: <strong>{activeBranch.branchName}</strong>.</p>}
            {branches.length === 0 ? <p className="mt-4 text-sm text-slate-500">No branches have been added yet.</p> :
              <div className="mt-4 divide-y divide-slate-100">
                {branches.map((branch) => <div key={branch._id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div><p className="font-medium text-slate-800">{branch.name}</p><p className="text-xs text-slate-500">{branch.address || "Address not provided"} · {branch.slug}</p></div>
                  <div className="flex items-center gap-3"><span className="text-xs text-slate-500">{branch.isActive ? "Active record" : "Inactive"}</span>{branch.isActive && <button type="button" onClick={() => void switchBranch(branch)} disabled={busy} className="rounded-lg border border-cyan-700 px-3 py-1.5 text-xs font-semibold text-cyan-800 disabled:opacity-50">Open branch</button>}</div>
                </div>)}
              </div>}
          </section>

          {canManage && <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-4 flex items-center gap-2 font-semibold"><Plus size={18}/> Add branch</h2>
            <form onSubmit={submitBranch} className="grid gap-3 md:grid-cols-2">
              {([
                ["name","Branch name"],["slug","Branch portal ID (optional)"],["email","Branch email"],["phone","Phone"],["address","Address"],["principalName","Principal name"],["declaredStudentCount","Initial student count"],["adminFirstName","Admin first name"],["adminLastName","Admin last name"],["adminEmail","Admin email"],["adminPassword","Admin password (min 8 characters)"],
              ] as const).map(([key,label]) => <input key={key} required={["name","email","adminFirstName","adminLastName","adminEmail","adminPassword"].includes(key)} type={key === "adminPassword" ? "password" : key === "declaredStudentCount" ? "number" : "text"} min={key === "adminPassword" ? 8 : undefined} value={branchForm[key]} onChange={(e) => setBranchForm((prev) => ({...prev,[key]:e.target.value}))} placeholder={label} className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:border-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-100"/>)}
              <button disabled={busy} className="rounded-lg bg-cyan-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 md:col-span-2">Create branch and administrator</button>
            </form>
          </section>}

          {canManage && <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><h2 className="flex items-center gap-2 font-semibold"><CreditCard size={18}/> Group subscription</h2><p className="text-sm text-slate-500">One subscription calculated from the combined active enrolment.</p></div>
              <select value={cycle} onChange={(e) => setCycle(e.target.value as BillingCycle)} className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900"><option value="monthly">Monthly</option><option value="termly">Termly</option><option value="annually">Annually</option></select>
            </div>
            {quote ? <>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Combined active enrolment</p><p className="mt-1 text-2xl font-bold">{quote.totalStudents.toLocaleString()}</p></div>
                <div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Group subscription price</p><p className="mt-1 text-2xl font-bold">{quote.totalStudents === 0 ? "No payment yet" : money(quote.amount)}</p></div>
              </div>
              <div className="mt-4"><h3 className="mb-2 flex items-center gap-2 text-sm font-semibold"><Users size={16}/> Branch contribution</h3>
                <div className="divide-y divide-slate-100">{quote.branchBreakdown.map((item) => <div key={item.schoolId} className="flex justify-between gap-3 py-2 text-sm"><span>{item.branchName}</span><span className="font-medium">{item.activeStudentCount.toLocaleString()} active students</span></div>)}</div>
              </div>
              {quote.totalStudents === 0 ? <p className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">No payment is required yet. You can create, open and configure branches freely. Once students are enrolled, EduTrack will combine active students across every branch and calculate one group subscription.</p> :
                quote.customPricingRequired ? <p className="mt-3 text-sm text-amber-700">{quote.reason || "Please contact EduTrack for custom group pricing."}</p> :
                <button onClick={() => void checkout()} disabled={busy || !canManage || !quote.amount} className="mt-4 rounded-lg bg-cyan-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Preparing checkout…" : "Continue to secure payment"}</button>}
              <p className="mt-2 text-xs text-slate-500">This estimate is refreshed from branch enrolment. Payment only starts after you continue.</p>
            </> : <p className="mt-4 text-sm text-slate-500">Billing quote is unavailable until the group has at least one branch.</p>}
          </section>}
        </>}
      </>}
    </div>
  );
}
