"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Building2, Plus, RefreshCw, Store, AlertCircle } from "lucide-react";
import api from "../../../../lib/axios";

type Business = {
  _id: string;
  name: string;
  businessType: string;
  description?: string;
  ownershipType: string;
  currency: string;
  status: string;
  createdAt: string;
};

const businessTypes = [
  ["general", "General business"],
  ["uniform_shop", "Uniform shop"],
  ["bookshop", "Bookshop"],
  ["canteen", "Canteen"],
  ["clinic", "Clinic"],
  ["pharmacy", "Pharmacy"],
  ["printing", "Printing"],
  ["other", "Other"],
];

export default function BusinessesPage() {
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    name: "",
    businessType: "general",
    ownershipType: "school_owned",
    description: "",
  });

  const loadBusinesses = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await api.get("/businesses");
      setBusinesses(response.data?.data ?? []);
    } catch (err: any) {
      setError(err.response?.data?.message || "Unable to load businesses.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadBusinesses(); }, [loadBusinesses]);

  async function createBusiness(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api.post("/businesses", form);
      setForm({ name: "", businessType: "general", ownershipType: "school_owned", description: "" });
      setShowCreate(false);
      await loadBusinesses();
    } catch (err: any) {
      setError(err.response?.data?.message || "Unable to create business.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-cyan-400/20 bg-gradient-to-br from-slate-900 via-slate-900 to-cyan-950 p-6 text-white shadow-xl">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-widest text-cyan-300">EduTrack Business Management</p>
            <h1 className="mt-2 text-2xl font-bold sm:text-3xl">Your businesses</h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-300">Manage shops, canteens, bookshops and other businesses independently from school fee payments.</p>
          </div>
          <button onClick={() => setShowCreate(true)} className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-3 text-sm font-bold text-slate-950 hover:bg-cyan-400">
            <Plus size={18} /> Add business
          </button>
        </div>
      </section>

      {error && <div role="alert" className="flex items-center gap-2 rounded-xl border border-red-400/30 bg-red-400/10 p-4 text-sm text-red-200"><AlertCircle size={18} />{error}</div>}

      {showCreate && (
        <form onSubmit={createBusiness} className="space-y-4 rounded-2xl border border-slate-700 bg-slate-900 p-5 text-white">
          <div className="flex items-center justify-between"><h2 className="text-lg font-bold">Create a business</h2><button type="button" onClick={() => setShowCreate(false)} className="text-sm text-slate-400 hover:text-white">Cancel</button></div>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="space-y-1 text-sm"><span className="text-slate-300">Business name</span><input required minLength={2} maxLength={120} value={form.name} onChange={e => setForm(v => ({...v,name:e.target.value}))} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-3 outline-none focus:border-cyan-400" placeholder="e.g. School Uniform Shop" /></label>
            <label className="space-y-1 text-sm"><span className="text-slate-300">Business type</span><select value={form.businessType} onChange={e => setForm(v => ({...v,businessType:e.target.value}))} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-3">{businessTypes.map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <label className="space-y-1 text-sm"><span className="text-slate-300">Ownership</span><select value={form.ownershipType} onChange={e => setForm(v => ({...v,ownershipType:e.target.value}))} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-3"><option value="school_owned">School owned</option><option value="independent">Independent business</option></select></label>
            <label className="space-y-1 text-sm md:col-span-2"><span className="text-slate-300">Description (optional)</span><textarea rows={3} maxLength={1000} value={form.description} onChange={e => setForm(v => ({...v,description:e.target.value}))} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-3 outline-none focus:border-cyan-400" placeholder="What does this business sell or provide?" /></label>
          </div>
          <button disabled={saving} className="rounded-xl bg-cyan-500 px-5 py-3 font-semibold text-slate-950 disabled:opacity-60">{saving ? "Creating..." : "Create business"}</button>
        </form>
      )}

      <div className="flex items-center justify-between"><h2 className="text-lg font-bold text-slate-100">Business workspaces</h2><button onClick={() => void loadBusinesses()} disabled={loading} className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"><RefreshCw size={15} className={loading ? "animate-spin" : ""}/> Refresh</button></div>
      {loading ? <div className="rounded-2xl border border-slate-800 bg-slate-900 p-10 text-center text-slate-400">Loading businesses...</div> : businesses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/60 p-10 text-center text-slate-300"><Store className="mx-auto mb-3 text-cyan-400" size={34}/><h3 className="font-semibold text-white">No businesses yet</h3><p className="mt-1 text-sm text-slate-400">Create your first business workspace to begin managing products and sales.</p><button onClick={() => setShowCreate(true)} className="mt-4 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-bold text-slate-950">Create your first business</button></div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {businesses.map(business => (
            <Link key={business._id} href={`/school-admin/businesses/${business._id}`} className="group rounded-2xl border border-slate-800 bg-slate-900 p-5 text-white transition hover:-translate-y-0.5 hover:border-cyan-400/50 hover:bg-slate-800">
              <div className="flex items-start justify-between"><div className="rounded-xl bg-cyan-400/10 p-3 text-cyan-300"><Building2 size={22}/></div><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${business.status === "active" ? "bg-emerald-400/10 text-emerald-300" : "bg-slate-700 text-slate-300"}`}>{business.status}</span></div>
              <h3 className="mt-4 text-lg font-bold group-hover:text-cyan-300">{business.name}</h3>
              <p className="mt-1 text-sm text-slate-400">{businessTypes.find(([value]) => value === business.businessType)?.[1] || business.businessType}</p>
              {business.description && <p className="mt-3 line-clamp-2 text-sm text-slate-400">{business.description}</p>}
              <div className="mt-5 flex items-center justify-between border-t border-slate-800 pt-4 text-xs text-slate-400"><span>{business.ownershipType === "school_owned" ? "School owned" : "Independent"}</span><span>{business.currency || "NGN"} · Open workspace →</span></div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
