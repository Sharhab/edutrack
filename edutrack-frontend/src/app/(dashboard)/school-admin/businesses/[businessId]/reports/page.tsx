"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, BarChart3, Download, RefreshCw, TrendingUp, Wallet, Package, ShoppingCart } from "lucide-react";
import api from "../../../../../../lib/axios";

type Summary = {
  period?: { from: string; to: string };
  sales?: { total: number; discounts: number; count: number; unitsSold: number };
  costOfGoodsSold?: number;
  grossProfit?: number;
  expenses?: { total: number; count: number };
  operatingProfit?: number;
  purchases?: { receivedTotal: number; count: number };
  inventory?: { unitsInStock: number; productCount: number };
  note?: string;
};
type Sale = {
  _id: string; receiptNumber: string; createdAt: string; total: number;
  amountPaid: number; balanceDue: number; paymentStatus: string; status: string;
  items?: Array<{ name: string; quantity: number; unitPrice: number; lineTotal: number }>;
  customer?: { name?: string; phone?: string };
};

const inputClass = "w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-400";
const money = (value: number) => new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 2 }).format(Number(value || 0));
const isoStart = (date: string) => new Date(date + "T00:00:00").toISOString();
const isoEnd = (date: string) => new Date(date + "T23:59:59.999").toISOString();
const currentMonth = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-01`; };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; };

export default function BusinessReportsPage() {
  const { businessId } = useParams<{ businessId: string }>();
  const [from, setFrom] = useState(currentMonth());
  const [to, setTo] = useState(today());
  const [summary, setSummary] = useState<Summary | null>(null);
  const [sales, setSales] = useState<Sale[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!from || !to || from > to) { setError("Choose a valid date range."); return; }
    setLoading(true); setError("");
    try {
      const params = new URLSearchParams({ from: isoStart(from), to: isoEnd(to) });
      const [summaryResponse, salesResponse] = await Promise.all([
        api.get(`/businesses/${businessId}/reports/summary?${params.toString()}`),
        api.get(`/businesses/${businessId}/reports/sales?${params.toString()}`),
      ]);
      setSummary(summaryResponse.data?.data ?? null);
      setSales(salesResponse.data?.data ?? []);
    } catch (err: any) {
      setError(err.response?.data?.message || "Unable to load business reports.");
    } finally { setLoading(false); }
  }, [businessId, from, to]);

  useEffect(() => { void load(); }, [load]);

  const metrics = useMemo(() => [
    { label: "Gross sales", value: money(summary?.sales?.total || 0), detail: `${summary?.sales?.count || 0} completed sales`, icon: ShoppingCart, style: "border-cyan-400/20 bg-cyan-400/5 text-cyan-300" },
    { label: "Cost of goods sold", value: money(summary?.costOfGoodsSold || 0), detail: `${summary?.sales?.unitsSold || 0} units sold`, icon: Package, style: "border-violet-400/20 bg-violet-400/5 text-violet-300" },
    { label: "Gross profit", value: money(summary?.grossProfit || 0), detail: "Sales less item cost", icon: TrendingUp, style: "border-emerald-400/20 bg-emerald-400/5 text-emerald-300" },
    { label: "Operating expenses", value: money(summary?.expenses?.total || 0), detail: `${summary?.expenses?.count || 0} expense records`, icon: Wallet, style: "border-amber-400/20 bg-amber-400/5 text-amber-300" },
    { label: "Operating profit", value: money(summary?.operatingProfit || 0), detail: "Gross profit less expenses", icon: BarChart3, style: "border-blue-400/20 bg-blue-400/5 text-blue-300" },
    { label: "Discounts", value: money(summary?.sales?.discounts || 0), detail: "Discounts on completed sales", icon: Wallet, style: "border-rose-400/20 bg-rose-400/5 text-rose-300" },
  ], [summary]);

  function exportSalesCsv() {
    const quote = (value: unknown) => `"${String(value ?? "").replaceAll('"','""')}"`;
    const rows = [["Receipt","Date","Customer","Items","Total","Paid","Balance","Payment status"], ...sales.map(sale => [
      sale.receiptNumber, sale.createdAt, sale.customer?.name || "", sale.items?.map(item => `${item.name} x ${item.quantity}`).join("; "),
      sale.total, sale.amountPaid, sale.balanceDue, sale.paymentStatus,
    ])];
    const csv = rows.map(row => row.map(quote).join(",")).join("\\r\\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = "business-sales-report.csv"; anchor.click(); URL.revokeObjectURL(url);
  }

  return <div className="space-y-6">
    <div>
      <Link href={`/school-admin/businesses/${businessId}`} className="mb-3 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"><ArrowLeft size={16}/> Business dashboard</Link>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="text-xs font-bold uppercase tracking-widest text-cyan-300">Business insights</p><h1 className="mt-1 text-2xl font-bold text-white">Reports</h1><p className="mt-1 text-sm text-slate-400">Review sales, stock costs, expenses and operating performance.</p></div>
        <button onClick={exportSalesCsv} disabled={!sales.length} className="inline-flex items-center gap-2 rounded-xl border border-slate-700 px-3 py-2.5 text-sm text-slate-200 disabled:opacity-40"><Download size={16}/> Export sales CSV</button>
      </div>
    </div>

    {error && <div role="alert" className="rounded-xl border border-red-400/30 bg-red-400/10 p-3 text-sm text-red-200">{error}</div>}

    <section className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <label className="space-y-1 text-xs text-slate-400">From date<input type="date" value={from} max={to || undefined} onChange={e => setFrom(e.target.value)} className={inputClass}/></label>
        <label className="space-y-1 text-xs text-slate-400">To date<input type="date" value={to} min={from || undefined} onChange={e => setTo(e.target.value)} className={inputClass}/></label>
        <button onClick={() => void load()} disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 disabled:opacity-50"><RefreshCw size={16} className={loading ? "animate-spin" : ""}/> Refresh report</button>
      </div>
    </section>

    {loading ? <div className="rounded-2xl border border-slate-800 bg-slate-900 p-12 text-center text-sm text-slate-400">Loading reports...</div> : <>
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {metrics.map(metric => { const Icon = metric.icon; return <div key={metric.label} className={`rounded-2xl border p-4 ${metric.style}`}><div className="flex items-center justify-between"><span className="text-sm text-slate-300">{metric.label}</span><Icon size={18}/></div><p className="mt-3 text-2xl font-bold text-white">{metric.value}</p><p className="mt-1 text-xs text-slate-400">{metric.detail}</p></div>; })}
      </section>

      <section className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5"><p className="text-sm text-slate-400">Received purchases</p><p className="mt-2 text-2xl font-bold text-white">{money(summary?.purchases?.receivedTotal || 0)}</p><p className="mt-1 text-xs text-slate-500">{summary?.purchases?.count || 0} purchases received in this period</p></div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5"><p className="text-sm text-slate-400">Current inventory snapshot</p><p className="mt-2 text-2xl font-bold text-white">{Number(summary?.inventory?.unitsInStock || 0).toLocaleString()} units</p><p className="mt-1 text-xs text-slate-500">{summary?.inventory?.productCount || 0} inventory balance records</p></div>
      </section>

      {summary?.note && <p className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs leading-5 text-slate-400">{summary.note}</p>}

      <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 p-4"><div><h2 className="font-semibold text-white">Completed sales</h2><p className="mt-1 text-xs text-slate-400">Up to 500 sales for the selected period</p></div><span className="rounded-full bg-slate-800 px-3 py-1 text-xs text-slate-300">{sales.length} records</span></div>
        {!sales.length ? <div className="p-10 text-center text-sm text-slate-400">No completed sales found for this period.</div> : <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-950/70 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Receipt</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3 text-right">Total</th><th className="px-4 py-3 text-right">Paid</th><th className="px-4 py-3 text-right">Balance</th><th className="px-4 py-3">Payment</th></tr></thead><tbody className="divide-y divide-slate-800">{sales.map(sale => <tr key={sale._id} className="text-slate-300"><td className="px-4 py-3 font-medium text-white">{sale.receiptNumber}</td><td className="whitespace-nowrap px-4 py-3 text-xs text-slate-400">{new Date(sale.createdAt).toLocaleString()}</td><td className="px-4 py-3">{sale.customer?.name || sale.customer?.phone || "Walk-in"}</td><td className="px-4 py-3 text-right font-semibold text-white">{money(sale.total)}</td><td className="px-4 py-3 text-right">{money(sale.amountPaid)}</td><td className="px-4 py-3 text-right">{money(sale.balanceDue)}</td><td className="px-4 py-3 capitalize">{sale.paymentStatus}</td></tr>)}</tbody></table></div>}
      </section>
    </>}
  </div>;
}
