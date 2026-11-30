"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Plus, RefreshCw, Search, Truck, PackageCheck } from "lucide-react";
import api from "../../../../../../lib/axios";

type Product = { _id: string; name: string; sku?: string; unit?: string; costPrice: number };
type Supplier = { _id: string; name: string; phone?: string };
type PurchaseItem = { productId: string; productName: string; quantity: number; unitCost: number; lineTotal: number };
type Purchase = {
  _id: string; purchaseNumber: string; supplierId?: Supplier | string | null;
  items: PurchaseItem[]; subtotal: number; additionalCost: number; total: number;
  amountPaid: number; balanceDue: number; paymentStatus: string;
  status: "draft" | "received" | "cancelled"; note?: string; createdAt: string;
};

const field = "w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-400";
const money = (value: number) => new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 2 }).format(Number(value || 0));

export default function BusinessPurchasesPage() {
  const { businessId } = useParams<{ businessId: string }>();
  const [products, setProducts] = useState<Product[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [supplierId, setSupplierId] = useState("");
  const [additionalCost, setAdditionalCost] = useState("0");
  const [amountPaid, setAmountPaid] = useState("0");
  const [note, setNote] = useState("");
  const [lines, setLines] = useState([{ productId: "", quantity: "1", unitCost: "0" }]);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [productRes, supplierRes, purchaseRes] = await Promise.all([
        api.get(`/businesses/${businessId}/products`),
        api.get(`/businesses/${businessId}/suppliers`),
        api.get(`/businesses/${businessId}/purchases`),
      ]);
      setProducts(productRes.data?.data ?? []);
      setSuppliers(supplierRes.data?.data ?? []);
      setPurchases(purchaseRes.data?.data ?? []);
    } catch (err: any) {
      setError(err.response?.data?.message || "Unable to load purchases.");
    } finally { setLoading(false); }
  }, [businessId]);

  useEffect(() => { void load(); }, [load]);

  const subtotal = useMemo(() => lines.reduce((sum, line) => sum + (Number(line.quantity) || 0) * (Number(line.unitCost) || 0), 0), [lines]);
  const total = subtotal + Math.max(0, Number(additionalCost) || 0);

  function updateLine(index: number, patch: Partial<(typeof lines)[number]>) {
    setLines(current => current.map((line, i) => i === index ? { ...line, ...patch } : line));
  }

  function selectProduct(index: number, productId: string) {
    const product = products.find(item => item._id === productId);
    updateLine(index, { productId, unitCost: String(product?.costPrice ?? 0) });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lines.some(line => !line.productId || Number(line.quantity) <= 0 || Number(line.unitCost) < 0)) {
      setError("Select a product and enter a valid quantity and unit cost for every line.");
      return;
    }
    setSaving(true); setError(""); setNotice("");
    try {
      await api.post(`/businesses/${businessId}/purchases`, {
        supplierId: supplierId || null,
        items: lines.map(line => ({ productId: line.productId, quantity: Number(line.quantity), unitCost: Number(line.unitCost) })),
        additionalCost: Number(additionalCost) || 0,
        amountPaid: Number(amountPaid) || 0,
        note,
      });
      setNotice("Purchase saved as a draft. Receive it when the goods have physically arrived.");
      setShowForm(false); setSupplierId(""); setAdditionalCost("0"); setAmountPaid("0"); setNote("");
      setLines([{ productId: "", quantity: "1", unitCost: "0" }]);
      await load();
    } catch (err: any) {
      setError(err.response?.data?.message || "Unable to create purchase.");
    } finally { setSaving(false); }
  }

  async function receive(purchaseId: string) {
    if (!window.confirm("Confirm that all goods in this purchase have physically arrived? This will increase stock.")) return;
    setSaving(true); setError(""); setNotice("");
    try {
      await api.post(`/businesses/${businessId}/purchases/${purchaseId}/receive`);
      setNotice("Purchase received. Inventory has been updated.");
      await load();
    } catch (err: any) {
      setError(err.response?.data?.message || "Unable to receive purchase.");
    } finally { setSaving(false); }
  }

  const filtered = purchases.filter(purchase => {
    const supplier = typeof purchase.supplierId === "object" ? purchase.supplierId?.name || "" : "";
    return [purchase.purchaseNumber, supplier, ...purchase.items.map(item => item.productName)].some(value => value.toLowerCase().includes(search.toLowerCase()));
  });

  return <div className="space-y-6">
    <div>
      <Link href={`/school-admin/businesses/${businessId}`} className="mb-3 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"><ArrowLeft size={16}/> Business dashboard</Link>
      <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-widest text-cyan-300">Procurement</p><h1 className="mt-1 text-2xl font-bold text-white">Purchases</h1><p className="mt-1 text-sm text-slate-400">Record supplier purchases and receive goods into inventory.</p></div>
      <button onClick={() => setShowForm(v => !v)} className="inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950"><Plus size={16}/> New purchase</button></div>
    </div>
    {error && <div role="alert" className="rounded-xl border border-red-400/30 bg-red-400/10 p-3 text-sm text-red-200">{error}</div>}
    {notice && <div role="status" className="rounded-xl border border-emerald-400/20 bg-emerald-400/10 p-3 text-sm text-emerald-200">{notice}</div>}

    {showForm && <form onSubmit={submit} className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-5">
      <h2 className="font-semibold text-white">Create purchase draft</h2>
      <div className="grid gap-3 md:grid-cols-2">
        <label className="space-y-1 text-sm text-slate-300">Supplier (optional)<select value={supplierId} onChange={e => setSupplierId(e.target.value)} className={field}><option value="">Select supplier</option>{suppliers.map(s => <option key={s._id} value={s._id}>{s.name}</option>)}</select></label>
        <label className="space-y-1 text-sm text-slate-300">Additional costs<input type="number" min="0" step="0.01" value={additionalCost} onChange={e => setAdditionalCost(e.target.value)} className={field}/></label>
      </div>
      <div className="space-y-3"><div className="flex items-center justify-between"><h3 className="text-sm font-semibold text-white">Purchase items</h3><button type="button" onClick={() => setLines(v => [...v, { productId: "", quantity: "1", unitCost: "0" }])} className="text-sm text-cyan-300">+ Add item</button></div>
        {lines.map((line,index) => <div key={index} className="grid gap-2 rounded-xl border border-slate-800 p-3 md:grid-cols-[minmax(0,2fr)_1fr_1fr_auto]">
          <label className="space-y-1 text-xs text-slate-400">Product<select required value={line.productId} onChange={e => selectProduct(index,e.target.value)} className={field}><option value="">Choose product</option>{products.map(p => <option key={p._id} value={p._id}>{p.name}{p.sku ? ` · ${p.sku}` : ""}</option>)}</select></label>
          <label className="space-y-1 text-xs text-slate-400">Quantity<input required type="number" min="0.000001" step="0.001" value={line.quantity} onChange={e => updateLine(index,{quantity:e.target.value})} className={field}/></label>
          <label className="space-y-1 text-xs text-slate-400">Unit cost<input required type="number" min="0" step="0.01" value={line.unitCost} onChange={e => updateLine(index,{unitCost:e.target.value})} className={field}/></label>
          <button type="button" disabled={lines.length === 1} onClick={() => setLines(v => v.filter((_,i) => i !== index))} className="self-end rounded-lg border border-slate-700 px-3 py-2.5 text-xs text-slate-300 disabled:opacity-30">Remove</button>
        </div>)}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <label className="space-y-1 text-sm text-slate-300">Amount paid<input type="number" min="0" step="0.01" value={amountPaid} onChange={e => setAmountPaid(e.target.value)} className={field}/></label>
        <label className="space-y-1 text-sm text-slate-300">Note<input maxLength={500} value={note} onChange={e => setNote(e.target.value)} className={field} placeholder="Invoice number or notes"/></label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-3"><p className="text-sm text-slate-400">Subtotal: <strong className="text-white">{money(subtotal)}</strong> · Total: <strong className="text-cyan-300">{money(total)}</strong></p><div className="flex gap-2"><button disabled={saving} className="rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 disabled:opacity-50">{saving ? "Saving..." : "Save draft"}</button><button type="button" onClick={() => setShowForm(false)} className="rounded-xl border border-slate-700 px-4 py-2.5 text-sm text-slate-300">Cancel</button></div></div>
      <p className="text-xs text-amber-300">Saving a purchase does not change stock. Use Receive goods only after checking that the delivery has arrived.</p>
    </form>}

    <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 p-4"><div><h2 className="font-semibold text-white">Purchase register</h2><p className="text-xs text-slate-500">{purchases.length} purchases loaded</p></div><div className="flex gap-2"><input value={search} onChange={e => setSearch(e.target.value)} className={field} placeholder="Search purchase or supplier"/><button onClick={() => void load()} aria-label="Refresh purchases" className="rounded-xl border border-slate-700 p-2 text-slate-300"><RefreshCw size={16}/></button></div></div>
      {loading ? <div className="p-10 text-center text-sm text-slate-400">Loading purchases...</div> : filtered.length === 0 ? <div className="p-10 text-center"><Truck size={28} className="mx-auto mb-2 text-slate-600"/><p className="text-white">No purchases found</p><p className="mt-1 text-sm text-slate-400">Create a purchase draft when you order stock.</p></div> : <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm"><thead className="bg-slate-950/70 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Purchase</th><th className="px-4 py-3">Supplier</th><th className="px-4 py-3">Items</th><th className="px-4 py-3 text-right">Total</th><th className="px-4 py-3 text-right">Balance</th><th className="px-4 py-3">Payment</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Action</th></tr></thead><tbody className="divide-y divide-slate-800">{filtered.map(p => <tr key={p._id} className="text-slate-300"><td className="px-4 py-3"><p className="font-semibold text-cyan-300">{p.purchaseNumber}</p><p className="text-xs text-slate-500">{new Date(p.createdAt).toLocaleDateString()}</p></td><td className="px-4 py-3">{typeof p.supplierId === "object" ? p.supplierId?.name : "—"}</td><td className="px-4 py-3">{p.items.length} line(s)</td><td className="px-4 py-3 text-right font-medium text-white">{money(p.total)}</td><td className="px-4 py-3 text-right text-amber-300">{money(p.balanceDue)}</td><td className="px-4 py-3 capitalize">{p.paymentStatus}</td><td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-xs capitalize ${p.status === "received" ? "bg-emerald-400/10 text-emerald-300" : "bg-amber-400/10 text-amber-300"}`}>{p.status}</span></td><td className="px-4 py-3">{p.status === "draft" ? <button disabled={saving} onClick={() => void receive(p._id)} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-400/10 px-3 py-2 text-xs font-semibold text-emerald-300 disabled:opacity-50"><PackageCheck size={14}/> Receive goods</button> : <span className="text-xs text-slate-500">Stock received</span>}</td></tr>)}</tbody></table></div>}
    </section>
  </div>;
}
