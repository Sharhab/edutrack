"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Boxes, History, RefreshCw, Search, Plus, AlertTriangle, TrendingDown, TrendingUp } from "lucide-react";
import api from "../../../../../../lib/axios";

type Product = { _id: string; name: string; sku?: string; unit?: string; trackInventory: boolean };
type Balance = { _id: string; quantity: number; productId: Product | string };
type Movement = { _id: string; type: string; quantity: number; balanceAfter: number; note?: string; reference?: string; createdAt: string; productId: Product | string };

const field = "w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-400";
const label = "block space-y-1.5 text-sm text-slate-300";

function productOf(value: Product | string, products: Product[]) {
  if (typeof value !== "string") return value;
  return products.find(product => product._id === value) || null;
}

export default function BusinessInventoryPage() {
  const { businessId } = useParams<{ businessId: string }>();
  const [products, setProducts] = useState<Product[]>([]);
  const [balances, setBalances] = useState<Balance[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ productId: "", type: "opening", quantity: "1", note: "" });

  const load = useCallback(async () => {
    if (!businessId) return;
    setLoading(true);
    setError("");
    try {
      const [productRes, inventoryRes, movementRes] = await Promise.all([
        api.get(`/businesses/${businessId}/products`),
        api.get(`/businesses/${businessId}/inventory`),
        api.get(`/businesses/${businessId}/inventory/movements`),
      ]);
      setProducts(productRes.data?.data ?? []);
      setBalances(inventoryRes.data?.data ?? []);
      setMovements(movementRes.data?.data ?? []);
    } catch (err: any) {
      setError(err.response?.data?.message || "Unable to load inventory.");
    } finally {
      setLoading(false);
    }
  }, [businessId]);

  useEffect(() => { void load(); }, [load]);

  const trackedProducts = products.filter(product => product.trackInventory);
  const balanceByProduct = useMemo(() => {
    const map = new Map<string, number>();
    balances.forEach(balance => {
      const id = typeof balance.productId === "string" ? balance.productId : balance.productId?._id;
      if (id) map.set(id, Number(balance.quantity || 0));
    });
    return map;
  }, [balances]);

  const rows = trackedProducts.map(product => ({
    product,
    quantity: balanceByProduct.get(product._id) ?? 0,
  })).filter(row =>
    [row.product.name, row.product.sku || ""].some(value => value.toLowerCase().includes(search.toLowerCase()))
  );

  async function submitAdjustment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await api.post(`/businesses/${businessId}/inventory/adjustments`, {
        productId: form.productId,
        type: form.type,
        quantity: Number(form.quantity),
        note: form.note,
      });
      setNotice(form.type === "opening" ? "Opening stock recorded." : "Stock adjustment recorded.");
      setForm({ productId: "", type: "opening", quantity: "1", note: "" });
      setShowForm(false);
      await load();
    } catch (err: any) {
      setError(err.response?.data?.message || "Unable to update stock.");
    } finally {
      setSaving(false);
    }
  }

  const lowStockCount = rows.filter(row => row.quantity <= 5).length;
  const totalUnits = rows.reduce((sum, row) => sum + row.quantity, 0);

  return (
    <div className="space-y-6">
      <div>
        <Link href={`/school-admin/businesses/${businessId}`} className="mb-3 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"><ArrowLeft size={16}/> Business dashboard</Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><p className="text-xs font-bold uppercase tracking-widest text-cyan-300">Stock control</p><h1 className="mt-1 text-2xl font-bold text-white">Inventory</h1><p className="mt-1 text-sm text-slate-400">Record opening stock, adjust quantities and review stock movement history.</p></div>
          <button onClick={() => setShowForm(value => !value)} className="inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400"><Plus size={16}/> Stock adjustment</button>
        </div>
      </div>

      {error && <div role="alert" className="rounded-xl border border-red-400/30 bg-red-400/10 p-3 text-sm text-red-200">{error}</div>}
      {notice && <div role="status" className="rounded-xl border border-emerald-400/20 bg-emerald-400/10 p-3 text-sm text-emerald-200">{notice}</div>}

      {showForm && <form onSubmit={submitAdjustment} className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <h2 className="font-semibold text-white">Record stock movement</h2>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <label className={label}>Product<select required value={form.productId} onChange={event => setForm(v => ({...v,productId:event.target.value}))} className={field}><option value="">Select product</option>{trackedProducts.map(product => <option key={product._id} value={product._id}>{product.name}{product.sku ? ` · ${product.sku}` : ""}</option>)}</select></label>
          <label className={label}>Movement type<select value={form.type} onChange={event => setForm(v => ({...v,type:event.target.value}))} className={field}><option value="opening">Opening stock (add)</option><option value="adjustment_in">Stock received (add)</option><option value="adjustment_out">Stock reduction (remove)</option></select></label>
          <label className={label}>Quantity<input required type="number" min="0.000001" step="0.001" value={form.quantity} onChange={event => setForm(v => ({...v,quantity:event.target.value}))} className={field}/></label>
          <label className={label}>Note<input maxLength={500} value={form.note} onChange={event => setForm(v => ({...v,note:event.target.value}))} className={field} placeholder="Reason or reference"/></label>
        </div>
        <div className="flex flex-wrap gap-2"><button disabled={saving || trackedProducts.length === 0} className="rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 disabled:opacity-50">{saving ? "Saving..." : "Save stock movement"}</button><button type="button" onClick={() => setShowForm(false)} className="rounded-xl border border-slate-700 px-4 py-2.5 text-sm text-slate-300">Cancel</button></div>
        {trackedProducts.length === 0 && <p className="text-xs text-amber-300">Create a product with stock tracking enabled before recording stock.</p>}
      </form>}

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4"><div className="flex items-center gap-2 text-sm text-slate-400"><Boxes size={16}/> Tracked products</div><p className="mt-2 text-2xl font-bold text-white">{trackedProducts.length}</p></div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4"><div className="flex items-center gap-2 text-sm text-slate-400"><TrendingUp size={16}/> Units in stock</div><p className="mt-2 text-2xl font-bold text-white">{totalUnits.toLocaleString("en-NG")}</p></div>
        <div className="rounded-2xl border border-amber-400/20 bg-amber-400/5 p-4"><div className="flex items-center gap-2 text-sm text-amber-300"><AlertTriangle size={16}/> Low stock (5 or fewer)</div><p className="mt-2 text-2xl font-bold text-amber-200">{lowStockCount}</p></div>
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 p-4"><h2 className="font-semibold text-white">Stock balances</h2><div className="flex items-center gap-2"><div className="relative"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"/><input value={search} onChange={event => setSearch(event.target.value)} className="rounded-xl border border-slate-700 bg-slate-950 py-2 pl-9 pr-3 text-sm text-white outline-none" placeholder="Search products"/></div><button onClick={() => void load()} disabled={loading} aria-label="Refresh inventory" className="rounded-xl border border-slate-700 p-2 text-slate-300"><RefreshCw size={16} className={loading ? "animate-spin" : ""}/></button></div></div>
        {loading ? <div className="p-10 text-center text-sm text-slate-400">Loading inventory...</div> : rows.length === 0 ? <div className="p-10 text-center text-sm text-slate-400">No tracked products found. Create products first.</div> : <div className="overflow-x-auto"><table className="w-full min-w-[600px] text-left text-sm"><thead className="bg-slate-950/70 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Product</th><th className="px-4 py-3">SKU</th><th className="px-4 py-3 text-right">Available quantity</th><th className="px-4 py-3">Stock status</th></tr></thead><tbody className="divide-y divide-slate-800">{rows.map(({product,quantity}) => <tr key={product._id}><td className="px-4 py-3 font-medium text-white">{product.name}<p className="text-xs text-slate-500">Unit: {product.unit || "piece"}</p></td><td className="px-4 py-3 text-slate-400">{product.sku || "—"}</td><td className="px-4 py-3 text-right font-semibold text-white">{quantity.toLocaleString("en-NG")}</td><td className="px-4 py-3">{quantity <= 5 ? <span className="rounded-full bg-amber-400/10 px-2.5 py-1 text-xs text-amber-300">Low stock</span> : <span className="rounded-full bg-emerald-400/10 px-2.5 py-1 text-xs text-emerald-300">In stock</span>}</td></tr>)}</tbody></table></div>}
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
        <div className="flex items-center gap-2 border-b border-slate-800 p-4"><History size={18} className="text-cyan-300"/><h2 className="font-semibold text-white">Recent stock movements</h2><span className="ml-auto text-xs text-slate-500">Latest 200</span></div>
        {loading ? <div className="p-8 text-center text-sm text-slate-400">Loading movements...</div> : movements.length === 0 ? <div className="p-8 text-center text-sm text-slate-400">No stock movements recorded yet.</div> : <div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left text-sm"><thead className="bg-slate-950/70 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Product</th><th className="px-4 py-3">Movement</th><th className="px-4 py-3 text-right">Quantity</th><th className="px-4 py-3 text-right">Balance after</th><th className="px-4 py-3">Note</th></tr></thead><tbody className="divide-y divide-slate-800">{movements.map(movement => { const product = productOf(movement.productId, products); const incoming = ["opening","purchase","adjustment_in","return_in","transfer_in"].includes(movement.type); return <tr key={movement._id} className="text-slate-300"><td className="whitespace-nowrap px-4 py-3 text-xs text-slate-400">{new Date(movement.createdAt).toLocaleString()}</td><td className="px-4 py-3 font-medium text-white">{product?.name || "Product"}</td><td className="px-4 py-3 capitalize">{movement.type.replaceAll("_"," ")}</td><td className={`px-4 py-3 text-right font-semibold ${incoming ? "text-emerald-300" : "text-rose-300"}`}>{incoming ? "+" : "-"}{movement.quantity}</td><td className="px-4 py-3 text-right">{movement.balanceAfter}</td><td className="max-w-[220px] truncate px-4 py-3 text-xs text-slate-500">{movement.note || movement.reference || "—"}</td></tr>; })}</tbody></table></div>}
      </section>
    </div>
  );
}
