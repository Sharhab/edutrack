"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { ArrowLeft, Plus, RefreshCw, Search, Truck } from "lucide-react";
import api from "../../../../../../lib/axios";

type Supplier = { _id: string; name: string; contactPerson?: string; phone?: string; email?: string; address?: string; notes?: string };

const field = "w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-400";

export default function BusinessSuppliersPage() {
  const { businessId } = useParams<{ businessId: string }>();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: "", contactPerson: "", phone: "", email: "", address: "", notes: "" });

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await api.get(`/businesses/${businessId}/suppliers`);
      setSuppliers(response.data?.data ?? []);
    } catch (err: any) {
      setError(err.response?.data?.message || "Unable to load suppliers.");
    } finally { setLoading(false); }
  }, [businessId]);

  useEffect(() => { void load(); }, [load]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError("");
    try {
      await api.post(`/businesses/${businessId}/suppliers`, form);
      setForm({ name: "", contactPerson: "", phone: "", email: "", address: "", notes: "" });
      setShowForm(false); await load();
    } catch (err: any) {
      setError(err.response?.data?.message || "Unable to save supplier.");
    } finally { setSaving(false); }
  }

  const filtered = suppliers.filter(supplier => [supplier.name, supplier.contactPerson || "", supplier.phone || "", supplier.email || ""].some(value => value.toLowerCase().includes(search.toLowerCase())));

  return <div className="space-y-6">
    <div><Link href={`/school-admin/businesses/${businessId}`} className="mb-3 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"><ArrowLeft size={16}/> Business dashboard</Link>
      <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-widest text-cyan-300">Procurement</p><h1 className="mt-1 text-2xl font-bold text-white">Suppliers</h1><p className="mt-1 text-sm text-slate-400">Keep supplier contacts and purchasing details for this business.</p></div>
        <button onClick={() => setShowForm(v => !v)} className="inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950"><Plus size={16}/> Add supplier</button></div>
    </div>
    {error && <div role="alert" className="rounded-xl border border-red-400/30 bg-red-400/10 p-3 text-sm text-red-200">{error}</div>}
    {showForm && <form onSubmit={submit} className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-5"><h2 className="font-semibold text-white">New supplier</h2>
      <div className="grid gap-3 md:grid-cols-2"><label className="space-y-1 text-sm text-slate-300">Supplier / company name<input required minLength={2} maxLength={160} className={field} value={form.name} onChange={e => setForm(v => ({...v,name:e.target.value}))}/></label>
      <label className="space-y-1 text-sm text-slate-300">Contact person<input maxLength={120} className={field} value={form.contactPerson} onChange={e => setForm(v => ({...v,contactPerson:e.target.value}))}/></label>
      <label className="space-y-1 text-sm text-slate-300">Phone<input maxLength={40} className={field} value={form.phone} onChange={e => setForm(v => ({...v,phone:e.target.value}))}/></label>
      <label className="space-y-1 text-sm text-slate-300">Email<input type="email" maxLength={160} className={field} value={form.email} onChange={e => setForm(v => ({...v,email:e.target.value}))}/></label>
      <label className="space-y-1 text-sm text-slate-300 md:col-span-2">Address<input maxLength={500} className={field} value={form.address} onChange={e => setForm(v => ({...v,address:e.target.value}))}/></label>
      <label className="space-y-1 text-sm text-slate-300 md:col-span-2">Notes<textarea rows={2} maxLength={1000} className={field} value={form.notes} onChange={e => setForm(v => ({...v,notes:e.target.value}))}/></label></div>
      <div className="flex gap-2"><button disabled={saving} className="rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 disabled:opacity-50">{saving ? "Saving..." : "Save supplier"}</button><button type="button" onClick={() => setShowForm(false)} className="rounded-xl border border-slate-700 px-4 py-2.5 text-sm text-slate-300">Cancel</button></div>
    </form>}
    <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 p-4"><div><h2 className="font-semibold text-white">Supplier directory</h2><p className="text-xs text-slate-500">{suppliers.length} suppliers</p></div><div className="flex gap-2"><div className="relative"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"/><input value={search} onChange={e => setSearch(e.target.value)} className={`${field} pl-9`} placeholder="Search suppliers"/></div><button onClick={() => void load()} aria-label="Refresh suppliers" className="rounded-xl border border-slate-700 p-2 text-slate-300"><RefreshCw size={16}/></button></div></div>
      {loading ? <div className="p-10 text-center text-sm text-slate-400">Loading suppliers...</div> : filtered.length === 0 ? <div className="p-10 text-center"><Truck size={28} className="mx-auto mb-2 text-slate-600"/><p className="text-white">No suppliers found</p><p className="mt-1 text-sm text-slate-400">Add a supplier to associate them with purchases.</p></div> : <div className="grid gap-3 p-4 md:grid-cols-2 xl:grid-cols-3">{filtered.map(s => <article key={s._id} className="rounded-xl border border-slate-800 bg-slate-950 p-4"><h3 className="font-semibold text-white">{s.name}</h3>{s.contactPerson && <p className="mt-1 text-sm text-slate-400">{s.contactPerson}</p>}<p className="mt-3 text-sm text-slate-300">{s.phone || "No phone"}</p><p className="text-sm text-slate-400">{s.email || "No email"}</p>{s.address && <p className="mt-2 text-xs text-slate-500">{s.address}</p>}</article>)}</div>}
    </section>
  </div>;
}
