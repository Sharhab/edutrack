"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Plus, RefreshCw, Search, Wallet, Download } from "lucide-react";
import api from "../../../../../../lib/axios";

type Expense = {
  _id: string; category: string; description: string; amount: number;
  paymentMethod: "cash" | "bank_transfer" | "pos" | "other";
  reference?: string; expenseDate: string; note?: string;
};

const field = "w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-400";
const money = (value: number) => new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 2 }).format(Number(value || 0));
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; };

export default function BusinessExpensesPage() {
  const { businessId } = useParams<{ businessId: string }>();
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ category: "Transport", description: "", amount: "", paymentMethod: "cash", reference: "", expenseDate: today(), note: "" });

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const params = new URLSearchParams();
      if (from) params.set("from", new Date(from + "T00:00:00").toISOString());
      if (to) params.set("to", new Date(to + "T23:59:59.999").toISOString());
      const response = await api.get(`/businesses/${businessId}/expenses?${params.toString()}`);
      setExpenses(response.data?.data ?? []);
    } catch (err: any) {
      setError(err.response?.data?.message || "Unable to load business expenses.");
    } finally { setLoading(false); }
  }, [businessId, from, to]);

  useEffect(() => { void load(); }, [load]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    try {
      await api.post(`/businesses/${businessId}/expenses`, {
        ...form, amount: Number(form.amount),
        expenseDate: new Date(form.expenseDate + "T12:00:00").toISOString(),
      });
      setNotice("Business expense recorded.");
      setForm({ category: "Transport", description: "", amount: "", paymentMethod: "cash", reference: "", expenseDate: today(), note: "" });
      setShowForm(false); await load();
    } catch (err: any) {
      setError(err.response?.data?.message || "Unable to record expense.");
    } finally { setSaving(false); }
  }

  const filtered = useMemo(() => expenses.filter(expense =>
    [expense.category, expense.description, expense.reference || "", expense.paymentMethod].some(value => value.toLowerCase().includes(search.toLowerCase()))
  ), [expenses, search]);
  const total = filtered.reduce((sum, expense) => sum + Number(expense.amount || 0), 0);
  const categories = ["Rent", "Salaries", "Utilities", "Transport", "Repairs", "Internet", "Stationery", "Marketing", "Bank charges", "Other"];

  function exportCsv() {
    const quote = (value: unknown) => `"${String(value ?? "").replaceAll('"','""')}"`;
    const rows = [["Date","Category","Description","Amount","Payment method","Reference","Note"], ...filtered.map(item => [item.expenseDate,item.category,item.description,item.amount,item.paymentMethod,item.reference,item.note])];
    const csv = rows.map(row => row.map(quote).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8;"}));
    const anchor = document.createElement("a"); anchor.href=url; anchor.download="business-expenses.csv"; anchor.click(); URL.revokeObjectURL(url);
  }

  return <div className="space-y-6">
    <div><Link href={`/school-admin/businesses/${businessId}`} className="mb-3 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"><ArrowLeft size={16}/> Business dashboard</Link>
      <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-widest text-cyan-300">Business finance</p><h1 className="mt-1 text-2xl font-bold text-white">Expenses</h1><p className="mt-1 text-sm text-slate-400">Record and review operating expenses separately from school fee payments.</p></div>
      <div className="flex gap-2"><button onClick={exportCsv} disabled={!filtered.length} className="inline-flex items-center gap-2 rounded-xl border border-slate-700 px-3 py-2.5 text-sm text-slate-200 disabled:opacity-40"><Download size={16}/> Export</button><button onClick={() => setShowForm(v => !v)} className="inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950"><Plus size={16}/> Record expense</button></div></div>
    </div>
    {error && <div role="alert" className="rounded-xl border border-red-400/30 bg-red-400/10 p-3 text-sm text-red-200">{error}</div>}
    {notice && <div role="status" className="rounded-xl border border-emerald-400/20 bg-emerald-400/10 p-3 text-sm text-emerald-200">{notice}</div>}

    {showForm && <form onSubmit={submit} className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-5"><h2 className="font-semibold text-white">Record a business expense</h2>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <label className="space-y-1 text-sm text-slate-300">Category<select required value={form.category} onChange={e => setForm(v => ({...v,category:e.target.value}))} className={field}>{categories.map(c => <option key={c}>{c}</option>)}</select></label>
        <label className="space-y-1 text-sm text-slate-300">Description<input required minLength={2} maxLength={500} value={form.description} onChange={e => setForm(v => ({...v,description:e.target.value}))} className={field} placeholder="What was the expense for?"/></label>
        <label className="space-y-1 text-sm text-slate-300">Amount<input required type="number" min="0.01" step="0.01" value={form.amount} onChange={e => setForm(v => ({...v,amount:e.target.value}))} className={field}/></label>
        <label className="space-y-1 text-sm text-slate-300">Payment method<select value={form.paymentMethod} onChange={e => setForm(v => ({...v,paymentMethod:e.target.value}))} className={field}><option value="cash">Cash</option><option value="bank_transfer">Bank transfer</option><option value="pos">POS / Card</option><option value="other">Other</option></select></label>
        <label className="space-y-1 text-sm text-slate-300">Expense date<input required type="date" value={form.expenseDate} onChange={e => setForm(v => ({...v,expenseDate:e.target.value}))} className={field}/></label>
        <label className="space-y-1 text-sm text-slate-300">Reference<input maxLength={120} value={form.reference} onChange={e => setForm(v => ({...v,reference:e.target.value}))} className={field} placeholder="Receipt / transaction ref"/></label>
        <label className="space-y-1 text-sm text-slate-300 md:col-span-2 xl:col-span-3">Notes<textarea rows={2} maxLength={500} value={form.note} onChange={e => setForm(v => ({...v,note:e.target.value}))} className={field}/></label>
      </div>
      <div className="flex gap-2"><button disabled={saving} className="rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 disabled:opacity-50">{saving ? "Saving..." : "Save expense"}</button><button type="button" onClick={() => setShowForm(false)} className="rounded-xl border border-slate-700 px-4 py-2.5 text-sm text-slate-300">Cancel</button></div>
    </form>}

    <div className="grid gap-3 sm:grid-cols-2"><div className="rounded-2xl border border-amber-400/20 bg-amber-400/5 p-4"><div className="flex items-center gap-2 text-sm text-amber-300"><Wallet size={16}/> Filtered expenses</div><p className="mt-2 text-2xl font-bold text-white">{money(total)}</p></div><div className="rounded-2xl border border-slate-800 bg-slate-900 p-4"><p className="text-sm text-slate-400">Expense records</p><p className="mt-2 text-2xl font-bold text-white">{filtered.length}</p></div></div>

    <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-4"><div className="grid gap-3 md:grid-cols-3"><label className="space-y-1 text-xs text-slate-400">From date<input type="date" value={from} onChange={e => setFrom(e.target.value)} className={field}/></label><label className="space-y-1 text-xs text-slate-400">To date<input type="date" min={from || undefined} value={to} onChange={e => setTo(e.target.value)} className={field}/></label><label className="space-y-1 text-xs text-slate-400">Search<input value={search} onChange={e => setSearch(e.target.value)} className={field} placeholder="Category, description or ref"/></label></div><div className="flex justify-end"><button onClick={() => {setFrom("");setTo("");setSearch("");}} className="text-xs text-cyan-300">Clear filters</button></div></section>

    <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">{loading ? <div className="p-10 text-center text-sm text-slate-400">Loading expenses...</div> : filtered.length === 0 ? <div className="p-10 text-center"><Wallet size={28} className="mx-auto mb-2 text-slate-600"/><p className="text-white">No expenses found</p><p className="mt-1 text-sm text-slate-400">Record an expense to start tracking business costs.</p></div> : <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-slate-950/70 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Category</th><th className="px-4 py-3">Description</th><th className="px-4 py-3">Method</th><th className="px-4 py-3">Reference</th><th className="px-4 py-3 text-right">Amount</th></tr></thead><tbody className="divide-y divide-slate-800">{filtered.map(expense => <tr key={expense._id} className="text-slate-300"><td className="whitespace-nowrap px-4 py-3 text-xs text-slate-400">{new Date(expense.expenseDate).toLocaleDateString()}</td><td className="px-4 py-3"><span className="rounded-full bg-slate-800 px-2.5 py-1 text-xs">{expense.category}</span></td><td className="px-4 py-3 text-white">{expense.description}{expense.note && <p className="mt-1 text-xs text-slate-500">{expense.note}</p>}</td><td className="px-4 py-3 capitalize">{expense.paymentMethod.replace("_"," ")}</td><td className="px-4 py-3 text-xs text-slate-500">{expense.reference || "—"}</td><td className="px-4 py-3 text-right font-semibold text-white">{money(expense.amount)}</td></tr>)}</tbody></table></div>}</section>
  </div>;
}
