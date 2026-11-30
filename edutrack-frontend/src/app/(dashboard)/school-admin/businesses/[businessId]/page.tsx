"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft, Boxes, ChartNoAxesCombined, ClipboardList, CreditCard,
  Package, Receipt, RefreshCw, ShoppingCart, Truck, Users, Wallet,
} from "lucide-react";
import api from "../../../../../lib/axios";

type Business = {
  _id: string;
  name: string;
  businessType: string;
  description?: string;
  currency?: string;
  status: string;
};

type Summary = {
  sales?: { total?: number; count?: number; unitsSold?: number; discounts?: number };
  costOfGoodsSold?: number;
  grossProfit?: number;
  expenses?: { total?: number; count?: number };
  operatingProfit?: number;
  purchases?: { receivedTotal?: number; count?: number };
  inventory?: { unitsInStock?: number; productCount?: number };
};

const nav = [
  { label: "Products", description: "Manage items, prices and categories", href: "products", icon: Package },
  { label: "Inventory", description: "Stock levels and stock movements", href: "inventory", icon: Boxes },
  { label: "Point of Sale", description: "Sell products and issue receipts", href: "pos", icon: ShoppingCart },
  { label: "Sales", description: "Review sales and payment status", href: "sales", icon: Receipt },
  { label: "Purchases", description: "Purchase orders and goods receiving", href: "purchases", icon: Truck },
  { label: "Suppliers", description: "Manage supplier contacts", href: "suppliers", icon: Users },
  { label: "Expenses", description: "Record business operating costs", href: "expenses", icon: Wallet },
  { label: "Reports", description: "Sales, profit and inventory summaries", href: "reports", icon: ChartNoAxesCombined },
  { label: "Staff", description: "Assign business roles and access", href: "staff", icon: Users },
];

function money(value: number | undefined, currency = "NGN") {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
}

export default function BusinessDashboardPage() {
  const params = useParams<{ businessId: string }>();
  const businessId = params.businessId;
  const [business, setBusiness] = useState<Business | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!businessId) return;
    setLoading(true);
    setError("");
    try {
      const [businessResponse, summaryResponse] = await Promise.all([
        api.get(`/businesses/${businessId}`),
        api.get(`/businesses/${businessId}/reports/summary`),
      ]);
      setBusiness(businessResponse.data?.data ?? null);
      setSummary(summaryResponse.data?.data ?? null);
    } catch (err: any) {
      setError(err.response?.data?.message || "Unable to load this business workspace.");
    } finally {
      setLoading(false);
    }
  }, [businessId]);

  useEffect(() => { void load(); }, [load]);

  const currency = business?.currency || "NGN";
  const cards = [
    { label: "Sales", value: money(summary?.sales?.total, currency), detail: `${summary?.sales?.count ?? 0} completed sales`, color: "text-emerald-300" },
    { label: "Gross profit", value: money(summary?.grossProfit, currency), detail: "Sales less cost of goods sold", color: "text-cyan-300" },
    { label: "Operating expenses", value: money(summary?.expenses?.total, currency), detail: `${summary?.expenses?.count ?? 0} recorded expenses`, color: "text-amber-300" },
    { label: "Operating profit", value: money(summary?.operatingProfit, currency), detail: "Gross profit less expenses", color: "text-violet-300" },
    { label: "Stock quantity", value: String(summary?.inventory?.unitsInStock ?? 0), detail: `${summary?.inventory?.productCount ?? 0} inventory balances`, color: "text-blue-300" },
    { label: "Received purchases", value: money(summary?.purchases?.receivedTotal, currency), detail: `${summary?.purchases?.count ?? 0} received purchases`, color: "text-pink-300" },
  ];

  if (loading) return <div className="rounded-2xl border border-slate-800 bg-slate-900 p-10 text-center text-slate-300">Loading business dashboard...</div>;

  if (error || !business) return (
    <div className="space-y-4 rounded-2xl border border-red-400/20 bg-red-400/5 p-6 text-red-200">
      <p>{error || "Business not found."}</p>
      <Link href="/school-admin/businesses" className="inline-flex items-center gap-2 text-sm font-semibold text-cyan-300"><ArrowLeft size={16}/> Back to businesses</Link>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/school-admin/businesses" className="mb-3 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"><ArrowLeft size={16}/> All businesses</Link>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-cyan-300">Business workspace</p>
          <h1 className="mt-1 text-2xl font-bold text-white sm:text-3xl">{business.name}</h1>
          <p className="mt-1 text-sm text-slate-400">{business.description || "Manage your products, stock, sales and business finances."}</p>
        </div>
        <button onClick={() => void load()} className="inline-flex items-center gap-2 rounded-xl border border-slate-700 px-4 py-2.5 text-sm text-slate-200 hover:bg-slate-800"><RefreshCw size={16}/> Refresh</button>
      </div>

      <section className="rounded-3xl border border-cyan-400/20 bg-gradient-to-br from-slate-900 via-slate-900 to-cyan-950 p-5 text-white">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><p className="text-sm text-cyan-200">Business overview</p><p className="mt-1 text-xs text-slate-400">Financial figures follow the reporting period selected by the API (current month by default).</p></div>
          <span className="rounded-full bg-emerald-400/10 px-3 py-1 text-xs font-semibold text-emerald-300">{business.status}</span>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {cards.map(card => (
            <div key={card.label} className="rounded-2xl border border-white/10 bg-slate-950/40 p-4">
              <p className="text-sm text-slate-400">{card.label}</p>
              <p className={`mt-2 text-2xl font-bold ${card.color}`}>{card.value}</p>
              <p className="mt-1 text-xs text-slate-500">{card.detail}</p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-bold text-white">Manage this business</h2><span className="text-xs text-slate-500">{business.currency || "NGN"}</span></div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {nav.map(item => {
            const Icon = item.icon;
            return <Link key={item.href} href={`/school-admin/businesses/${businessId}/${item.href}`} className="group rounded-2xl border border-slate-800 bg-slate-900 p-4 transition hover:border-cyan-400/40 hover:bg-slate-800">
              <div className="flex items-center gap-3"><span className="rounded-xl bg-cyan-400/10 p-2.5 text-cyan-300"><Icon size={20}/></span><div><h3 className="font-semibold text-white group-hover:text-cyan-300">{item.label}</h3><p className="mt-0.5 text-xs text-slate-400">{item.description}</p></div></div>
            </Link>;
          })}
        </div>
      </section>
    </div>
  );
}
