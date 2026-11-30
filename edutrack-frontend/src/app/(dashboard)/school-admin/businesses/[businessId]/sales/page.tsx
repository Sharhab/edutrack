"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Search, RefreshCw, Receipt, Eye, X, CalendarDays, Download } from "lucide-react";
import api from "../../../../../../lib/axios";

type Sale = {
  _id: string;
  receiptNumber: string;
  items: { name: string; sku?: string; quantity: number; unitPrice: number; lineTotal: number }[];
  subtotal: number;
  discount: number;
  total: number;
  amountPaid: number;
  balanceDue: number;
  paymentStatus: "paid" | "partial" | "unpaid";
  status: "completed" | "voided" | "refunded";
  customer?: { name?: string; phone?: string };
  createdBy?: string;
  createdAt: string;
};

const money = (value: number) => new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 2 }).format(Number(value || 0));

function dateInput(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default function BusinessSalesPage() {
  const { businessId } = useParams<{ businessId: string }>();
  const [sales, setSales] = useState<Sale[]>([]);
  const [selected, setSelected] = useState<Sale | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const load = useCallback(async () => {
    if (!businessId) return;
    setLoading(true);
    setError("");
    try {
      const response = await api.get(`/businesses/${businessId}/sales?limit=100`);
      setSales(response.data?.data ?? []);
    } catch (err: any) {
      setError(err.response?.data?.message || "Unable to load sales history.");
    } finally {
      setLoading(false);
    }
  }, [businessId]);

  useEffect(() => { void load(); }, [load]);

  const filtered = useMemo(() => sales.filter(sale => {
    const term = search.trim().toLowerCase();
    const matchesSearch = !term || [
      sale.receiptNumber,
      sale.customer?.name || "",
      sale.customer?.phone || "",
      ...sale.items.map(item => item.name),
    ].some(value => value.toLowerCase().includes(term));
    const matchesPayment = paymentFilter === "all" || sale.paymentStatus === paymentFilter;
    const matchesStatus = statusFilter === "all" || sale.status === statusFilter;
    const saleDate = dateInput(new Date(sale.createdAt));
    const matchesFrom = !fromDate || saleDate >= fromDate;
    const matchesTo = !toDate || saleDate <= toDate;
    return matchesSearch && matchesPayment && matchesStatus && matchesFrom && matchesTo;
  }), [sales, search, paymentFilter, statusFilter, fromDate, toDate]);

  const totals = filtered.reduce((acc, sale) => ({
    sales: acc.sales + sale.total,
    collected: acc.collected + sale.amountPaid,
    outstanding: acc.outstanding + sale.balanceDue,
  }), { sales: 0, collected: 0, outstanding: 0 });

  function exportCsv() {
    const escape = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
    const rows = [
      ["Receipt", "Date", "Customer", "Phone", "Subtotal", "Discount", "Total", "Paid", "Balance", "Payment status", "Sale status", "Items"],
      ...filtered.map(sale => [
        sale.receiptNumber,
        new Date(sale.createdAt).toISOString(),
        sale.customer?.name || "",
        sale.customer?.phone || "",
        sale.subtotal,
        sale.discount,
        sale.total,
        sale.amountPaid,
        sale.balanceDue,
        sale.paymentStatus,
        sale.status,
        sale.items.map(item => `${item.name} x ${item.quantity}`).join("; "),
      ]),
    ];
    const csv = rows.map(row => row.map(escape).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "business-sales.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div>
        <Link href={`/school-admin/businesses/${businessId}`} className="mb-3 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"><ArrowLeft size={16}/> Business dashboard</Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><p className="text-xs font-bold uppercase tracking-widest text-cyan-300">Transactions</p><h1 className="mt-1 text-2xl font-bold text-white">Sales history</h1><p className="mt-1 text-sm text-slate-400">Find receipts, review payments and track outstanding balances.</p></div>
          <div className="flex gap-2"><button onClick={exportCsv} disabled={!filtered.length} className="inline-flex items-center gap-2 rounded-xl border border-slate-700 px-3 py-2.5 text-sm text-slate-200 disabled:opacity-40"><Download size={16}/> Export CSV</button><button onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-slate-700 px-3 py-2.5 text-sm text-slate-200"><RefreshCw size={16} className={loading ? "animate-spin" : ""}/> Refresh</button></div>
        </div>
      </div>

      {error && <div role="alert" className="rounded-xl border border-red-400/30 bg-red-400/10 p-3 text-sm text-red-200">{error}</div>}

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4"><p className="text-sm text-slate-400">Filtered sales</p><p className="mt-1 text-2xl font-bold text-white">{money(totals.sales)}</p></div>
        <div className="rounded-2xl border border-emerald-400/20 bg-emerald-400/5 p-4"><p className="text-sm text-emerald-300">Payments received</p><p className="mt-1 text-2xl font-bold text-white">{money(totals.collected)}</p></div>
        <div className="rounded-2xl border border-amber-400/20 bg-amber-400/5 p-4"><p className="text-sm text-amber-300">Outstanding balance</p><p className="mt-1 text-2xl font-bold text-white">{money(totals.outstanding)}</p></div>
      </div>

      <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-4">
        <div className="relative"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"/><input value={search} onChange={event => setSearch(event.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2.5 pl-9 pr-3 text-sm text-white outline-none focus:border-cyan-400" placeholder="Search receipt, customer, phone or product"/></div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-xs text-slate-400">Payment status<select value={paymentFilter} onChange={event => setPaymentFilter(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"><option value="all">All payments</option><option value="paid">Paid</option><option value="partial">Partially paid</option><option value="unpaid">Unpaid</option></select></label>
          <label className="text-xs text-slate-400">Sale status<select value={statusFilter} onChange={event => setStatusFilter(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"><option value="all">All sales</option><option value="completed">Completed</option><option value="voided">Voided</option><option value="refunded">Refunded</option></select></label>
          <label className="text-xs text-slate-400">From date<input type="date" value={fromDate} onChange={event => setFromDate(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"/></label>
          <label className="text-xs text-slate-400">To date<input type="date" min={fromDate || undefined} value={toDate} onChange={event => setToDate(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"/></label>
        </div>
        <div className="flex items-center justify-between text-xs text-slate-500"><span><CalendarDays size={13} className="mr-1 inline"/>Showing {filtered.length} of {sales.length} loaded sales</span><button onClick={() => { setSearch(""); setPaymentFilter("all"); setStatusFilter("all"); setFromDate(""); setToDate(""); }} className="text-cyan-300 hover:text-cyan-200">Clear filters</button></div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
        {loading ? <div className="p-10 text-center text-sm text-slate-400">Loading sales...</div> : filtered.length === 0 ? <div className="p-10 text-center"><Receipt size={30} className="mx-auto mb-2 text-slate-600"/><p className="font-medium text-white">No sales found</p><p className="mt-1 text-sm text-slate-400">Try changing your filters or complete a sale from the POS.</p></div> : <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm"><thead className="bg-slate-950/70 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Receipt</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3 text-right">Total</th><th className="px-4 py-3 text-right">Paid</th><th className="px-4 py-3 text-right">Balance</th><th className="px-4 py-3">Payment</th><th className="px-4 py-3">Sale</th><th className="px-4 py-3"></th></tr></thead><tbody className="divide-y divide-slate-800">{filtered.map(sale => <tr key={sale._id} className="text-slate-300"><td className="px-4 py-3 font-semibold text-cyan-300">{sale.receiptNumber}</td><td className="whitespace-nowrap px-4 py-3 text-xs text-slate-400">{new Date(sale.createdAt).toLocaleString()}</td><td className="px-4 py-3"><p className="text-white">{sale.customer?.name || "Walk-in customer"}</p><p className="text-xs text-slate-500">{sale.customer?.phone || "—"}</p></td><td className="px-4 py-3 text-right font-medium text-white">{money(sale.total)}</td><td className="px-4 py-3 text-right text-emerald-300">{money(sale.amountPaid)}</td><td className="px-4 py-3 text-right text-amber-300">{money(sale.balanceDue)}</td><td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-xs capitalize ${sale.paymentStatus === "paid" ? "bg-emerald-400/10 text-emerald-300" : sale.paymentStatus === "partial" ? "bg-amber-400/10 text-amber-300" : "bg-rose-400/10 text-rose-300"}`}>{sale.paymentStatus}</span></td><td className="px-4 py-3 text-xs capitalize">{sale.status}</td><td className="px-4 py-3"><button onClick={() => setSelected(sale)} aria-label="View receipt" className="rounded-lg border border-slate-700 p-2 text-slate-300 hover:border-cyan-400/50 hover:text-cyan-300"><Eye size={16}/></button></td></tr>)}</tbody></table></div>}
      </section>

      {selected && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3" role="dialog" aria-modal="true" aria-label="Sale receipt details">
        <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl">
          <div className="flex items-center justify-between"><div><p className="text-xs uppercase tracking-widest text-cyan-300">Sale receipt</p><h2 className="mt-1 text-xl font-bold text-white">{selected.receiptNumber}</h2></div><button onClick={() => setSelected(null)} aria-label="Close receipt" className="rounded-lg border border-slate-700 p-2 text-slate-300"><X size={18}/></button></div>
          <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2"><p className="text-slate-400">Date: <strong className="text-white">{new Date(selected.createdAt).toLocaleString()}</strong></p><p className="text-slate-400">Customer: <strong className="text-white">{selected.customer?.name || "Walk-in"}</strong></p><p className="text-slate-400">Phone: <strong className="text-white">{selected.customer?.phone || "—"}</strong></p><p className="text-slate-400">Payment status: <strong className="capitalize text-white">{selected.paymentStatus}</strong></p></div>
          <div className="mt-5 overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-xs text-slate-500"><tr><th className="py-2">Product</th><th className="py-2 text-right">Qty</th><th className="py-2 text-right">Unit price</th><th className="py-2 text-right">Amount</th></tr></thead><tbody className="divide-y divide-slate-800">{selected.items.map((item,index)=><tr key={index}><td className="py-3 text-white">{item.name}</td><td className="py-3 text-right text-slate-300">{item.quantity}</td><td className="py-3 text-right text-slate-300">{money(item.unitPrice)}</td><td className="py-3 text-right text-white">{money(item.lineTotal)}</td></tr>)}</tbody></table></div>
          <div className="ml-auto mt-4 max-w-xs space-y-2 text-sm"><p className="flex justify-between text-slate-400"><span>Subtotal</span><strong className="text-white">{money(selected.subtotal)}</strong></p><p className="flex justify-between text-slate-400"><span>Discount</span><strong className="text-white">{money(selected.discount)}</strong></p><p className="flex justify-between border-t border-slate-700 pt-2 text-slate-300"><span>Total</span><strong className="text-white">{money(selected.total)}</strong></p><p className="flex justify-between text-slate-400"><span>Paid</span><strong className="text-emerald-300">{money(selected.amountPaid)}</strong></p><p className="flex justify-between text-slate-400"><span>Balance due</span><strong className="text-amber-300">{money(selected.balanceDue)}</strong></p></div>
          <button onClick={() => window.print()} className="mt-5 rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800">Print receipt</button>
        </div>
      </div>}
    </div>
  );
}
