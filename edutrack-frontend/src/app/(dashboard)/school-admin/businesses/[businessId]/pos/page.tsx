"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Search, ShoppingCart, Plus, Minus, Trash2, RefreshCw, Receipt, CheckCircle2, AlertCircle } from "lucide-react";
import api from "../../../../../../lib/axios";

type Product = { _id: string; name: string; sku?: string; barcode?: string; unit?: string; sellingPrice: number; trackInventory: boolean };
type Balance = { quantity: number; productId: string | { _id: string } };
type CartLine = { product: Product; quantity: number };
type Sale = { _id: string; receiptNumber: string; items: { name: string; quantity: number; unitPrice: number; lineTotal: number }[]; subtotal: number; discount: number; total: number; amountPaid: number; balanceDue: number; paymentStatus: string; createdAt: string; customer?: { name?: string; phone?: string } };

const input = "w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-400";
const money = (value: number) => new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 2 }).format(value || 0);

export default function BusinessPOSPage() {
  const { businessId } = useParams<{ businessId: string }>();
  const [products, setProducts] = useState<Product[]>([]);
  const [balances, setBalances] = useState<Balance[]>([]);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [discount, setDiscount] = useState("0");
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [amountPaid, setAmountPaid] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [lastSale, setLastSale] = useState<Sale | null>(null);

  const load = useCallback(async () => {
    if (!businessId) return;
    setLoading(true);
    setError("");
    try {
      const [productRes, inventoryRes] = await Promise.all([
        api.get(`/businesses/${businessId}/products`),
        api.get(`/businesses/${businessId}/inventory`),
      ]);
      setProducts(productRes.data?.data ?? []);
      setBalances(inventoryRes.data?.data ?? []);
    } catch (err: any) {
      setError(err.response?.data?.message || "Unable to load POS products.");
    } finally {
      setLoading(false);
    }
  }, [businessId]);

  useEffect(() => { void load(); }, [load]);

  const stockMap = useMemo(() => {
    const map = new Map<string, number>();
    balances.forEach(row => {
      const id = typeof row.productId === "string" ? row.productId : row.productId?._id;
      if (id) map.set(id, Number(row.quantity || 0));
    });
    return map;
  }, [balances]);

  const filteredProducts = products.filter(product =>
    [product.name, product.sku || "", product.barcode || ""].some(value => value.toLowerCase().includes(search.toLowerCase()))
  );

  const subtotal = cart.reduce((sum, line) => sum + line.product.sellingPrice * line.quantity, 0);
  const safeDiscount = Math.max(0, Number(discount) || 0);
  const total = Math.max(0, subtotal - safeDiscount);
  const paid = amountPaid.trim() === "" ? total : Math.max(0, Number(amountPaid) || 0);
  const balanceDue = Math.max(0, total - paid);

  function addProduct(product: Product) {
    setError("");
    const existing = cart.find(line => line.product._id === product._id);
    const nextQuantity = (existing?.quantity || 0) + 1;
    if (product.trackInventory && nextQuantity > (stockMap.get(product._id) || 0)) {
      setError(`Insufficient stock for ${product.name}.`);
      return;
    }
    setCart(current => existing
      ? current.map(line => line.product._id === product._id ? { ...line, quantity: nextQuantity } : line)
      : [...current, { product, quantity: 1 }]
    );
  }

  function changeQuantity(productId: string, quantity: number) {
    const line = cart.find(item => item.product._id === productId);
    if (!line) return;
    if (quantity <= 0) {
      setCart(current => current.filter(item => item.product._id !== productId));
      return;
    }
    if (line.product.trackInventory && quantity > (stockMap.get(productId) || 0)) {
      setError(`Only ${stockMap.get(productId) || 0} units are available.`);
      return;
    }
    setError("");
    setCart(current => current.map(item => item.product._id === productId ? { ...item, quantity } : item));
  }

  async function checkout() {
    if (!cart.length) { setError("Add at least one product to the cart."); return; }
    if (safeDiscount > subtotal) { setError("Discount cannot exceed subtotal."); return; }
    if (paid > total) { setError("Amount paid cannot exceed total."); return; }
    if (paid <= 0 && total > 0) { setError("Enter a payment amount. Use 0 only for a fully discounted sale."); return; }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await api.post(`/businesses/${businessId}/sales`, {
        idempotencyKey: globalThis.crypto.randomUUID(),
        items: cart.map(line => ({ productId: line.product._id, quantity: line.quantity })),
        discount: safeDiscount,
        payments: paid > 0 ? [{ method: paymentMethod, amount: paid }] : [],
        customer: { name: customerName, phone: customerPhone },
      });
      setLastSale(response.data?.data ?? null);
      setNotice("Sale completed and receipt generated.");
      setCart([]);
      setDiscount("0");
      setAmountPaid("");
      setCustomerName("");
      setCustomerPhone("");
      await load();
    } catch (err: any) {
      setError(err.response?.data?.message || "Unable to complete sale.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <Link href={`/school-admin/businesses/${businessId}`} className="mb-3 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"><ArrowLeft size={16}/> Business dashboard</Link>
        <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-widest text-cyan-300">Sales counter</p><h1 className="mt-1 text-2xl font-bold text-white">Point of Sale</h1><p className="mt-1 text-sm text-slate-400">Select products, build a cart and complete a sale.</p></div><button onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-slate-700 px-3 py-2.5 text-sm text-slate-300"><RefreshCw size={16} className={loading ? "animate-spin" : ""}/> Refresh stock</button></div>
      </div>

      {error && <div role="alert" className="flex items-center gap-2 rounded-xl border border-red-400/30 bg-red-400/10 p-3 text-sm text-red-200"><AlertCircle size={17}/>{error}</div>}
      {notice && <div role="status" className="flex items-center gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/10 p-3 text-sm text-emerald-200"><CheckCircle2 size={17}/>{notice}</div>}

      {lastSale && <section className="rounded-2xl border border-emerald-400/20 bg-slate-900 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2 text-emerald-300"><Receipt size={19}/><h2 className="font-bold">Sale receipt</h2></div><button onClick={() => setLastSale(null)} className="text-sm text-slate-400 hover:text-white">Dismiss</button></div>
        <div className="mt-3 grid gap-2 text-sm text-slate-300 sm:grid-cols-3"><p>Receipt: <strong className="text-white">{lastSale.receiptNumber}</strong></p><p>Status: <strong className="capitalize text-white">{lastSale.paymentStatus}</strong></p><p>Date: <strong className="text-white">{new Date(lastSale.createdAt).toLocaleString()}</strong></p></div>
        <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-xs text-slate-500"><tr><th className="py-2">Item</th><th className="py-2 text-right">Qty</th><th className="py-2 text-right">Price</th><th className="py-2 text-right">Total</th></tr></thead><tbody className="divide-y divide-slate-800">{lastSale.items.map((item,index)=><tr key={index}><td className="py-2 text-white">{item.name}</td><td className="py-2 text-right text-slate-300">{item.quantity}</td><td className="py-2 text-right text-slate-300">{money(item.unitPrice)}</td><td className="py-2 text-right text-white">{money(item.lineTotal)}</td></tr>)}</tbody></table></div>
        <div className="ml-auto mt-4 max-w-xs space-y-1 text-sm"><p className="flex justify-between text-slate-400"><span>Total</span><strong className="text-white">{money(lastSale.total)}</strong></p><p className="flex justify-between text-slate-400"><span>Paid</span><strong className="text-white">{money(lastSale.amountPaid)}</strong></p><p className="flex justify-between text-slate-400"><span>Balance due</span><strong className="text-amber-300">{money(lastSale.balanceDue)}</strong></p></div>
        <button onClick={() => window.print()} className="mt-4 rounded-xl border border-slate-700 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800">Print receipt</button>
      </section>}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_420px]">
        <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
          <div className="border-b border-slate-800 p-4"><h2 className="font-semibold text-white">Select products</h2><div className="relative mt-3"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"/><input value={search} onChange={event => setSearch(event.target.value)} className={`${input} pl-9`} placeholder="Search name, SKU or barcode"/></div></div>
          {loading ? <div className="p-10 text-center text-sm text-slate-400">Loading products...</div> : filteredProducts.length === 0 ? <div className="p-10 text-center text-sm text-slate-400">No products found.</div> : <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">{filteredProducts.map(product => { const stock = stockMap.get(product._id) || 0; const unavailable = product.trackInventory && stock <= 0; return <button key={product._id} type="button" disabled={unavailable} onClick={() => addProduct(product)} className="rounded-xl border border-slate-700 bg-slate-950 p-3 text-left transition hover:border-cyan-400/50 disabled:cursor-not-allowed disabled:opacity-40"><div className="flex items-start justify-between gap-2"><span className="font-semibold text-white">{product.name}</span><Plus size={16} className="shrink-0 text-cyan-300"/></div><p className="mt-2 text-lg font-bold text-cyan-300">{money(product.sellingPrice)}</p><p className="mt-1 text-xs text-slate-500">{product.sku || "No SKU"} · {product.trackInventory ? `${stock} ${product.unit || "units"} available` : "Stock not tracked"}</p></button>; })}</div>}
        </section>

        <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-4 xl:sticky xl:top-4">
          <div className="flex items-center justify-between"><h2 className="flex items-center gap-2 font-semibold text-white"><ShoppingCart size={18} className="text-cyan-300"/> Current sale</h2><span className="rounded-full bg-slate-800 px-2.5 py-1 text-xs text-slate-400">{cart.length} items</span></div>
          {cart.length === 0 ? <div className="rounded-xl border border-dashed border-slate-700 p-7 text-center text-sm text-slate-500">Your cart is empty. Select products to begin.</div> : <div className="max-h-72 space-y-3 overflow-y-auto">{cart.map(line => <div key={line.product._id} className="border-b border-slate-800 pb-3"><div className="flex items-start justify-between gap-2"><div><p className="text-sm font-medium text-white">{line.product.name}</p><p className="text-xs text-slate-500">{money(line.product.sellingPrice)} each</p></div><button onClick={() => changeQuantity(line.product._id,0)} aria-label="Remove product" className="text-slate-500 hover:text-rose-300"><Trash2 size={16}/></button></div><div className="mt-2 flex items-center justify-between"><div className="flex items-center gap-2"><button onClick={() => changeQuantity(line.product._id,line.quantity-1)} className="rounded-lg border border-slate-700 p-1.5 text-slate-300"><Minus size={14}/></button><span className="min-w-6 text-center text-sm text-white">{line.quantity}</span><button onClick={() => changeQuantity(line.product._id,line.quantity+1)} className="rounded-lg border border-slate-700 p-1.5 text-slate-300"><Plus size={14}/></button></div><strong className="text-sm text-white">{money(line.product.sellingPrice*line.quantity)}</strong></div></div>)}</div>}

          <div className="space-y-3 border-t border-slate-800 pt-4">
            <div className="grid grid-cols-2 gap-2"><label className="text-xs text-slate-400">Customer name<input value={customerName} onChange={event => setCustomerName(event.target.value)} className={`${input} mt-1`} placeholder="Optional"/></label><label className="text-xs text-slate-400">Phone<input value={customerPhone} onChange={event => setCustomerPhone(event.target.value)} className={`${input} mt-1`} placeholder="Optional"/></label></div>
            <label className="block text-xs text-slate-400">Discount<input type="number" min="0" step="0.01" value={discount} onChange={event => setDiscount(event.target.value)} className={`${input} mt-1`}/></label>
            <div className="space-y-1 text-sm"><p className="flex justify-between text-slate-400"><span>Subtotal</span><span>{money(subtotal)}</span></p><p className="flex justify-between text-slate-400"><span>Discount</span><span>-{money(safeDiscount)}</span></p><p className="flex justify-between border-t border-slate-800 pt-2 text-base font-bold text-white"><span>Total</span><span>{money(total)}</span></p></div>
            <label className="block text-xs text-slate-400">Payment method<select value={paymentMethod} onChange={event => setPaymentMethod(event.target.value)} className={`${input} mt-1`}><option value="cash">Cash</option><option value="bank_transfer">Bank transfer</option><option value="pos">POS / Card</option><option value="other">Other</option></select></label>
            <label className="block text-xs text-slate-400">Amount received<input type="number" min="0" max={total} step="0.01" value={amountPaid} onChange={event => setAmountPaid(event.target.value)} className={`${input} mt-1`} placeholder={total.toFixed(2)}/></label>
            <p className="flex justify-between text-sm"><span className="text-slate-400">Balance due</span><strong className={balanceDue > 0 ? "text-amber-300" : "text-emerald-300"}>{money(balanceDue)}</strong></p>
            <button onClick={() => void checkout()} disabled={saving || loading || cart.length === 0} className="w-full rounded-xl bg-cyan-500 px-4 py-3 font-bold text-slate-950 hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-50">{saving ? "Processing sale..." : "Complete sale"}</button>
            <p className="text-center text-[11px] text-slate-500">Prices and stock are verified again by the server during checkout.</p>
          </div>
        </section>
      </div>
    </div>
  );
}
