"use client";

import type { FormEvent } from "react";
import { useCallback, useEffect, useState } from "react";
import api from "../../../../../lib/axios";

type RefValue = string | { _id?: string; name?: string; email?: string };
type Invoice = {
  _id: string;
  schoolId: RefValue;
  sessionId: RefValue;
  termId: RefValue;
  studentCount: number;
  amount: number;
  currency: string;
  status: string;
  invoiceNumber: string;
  paymentReference?: string;
};

const label = (value: RefValue) =>
  typeof value === "string" ? value : value?.name || value?.email || value?._id || "—";

const money = (amount: number) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(Number(amount || 0));

export default function SuperAdminReportCardBillingPage() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Invoice | null>(null);
  const [amount, setAmount] = useState("");
  const [externalReference, setExternalReference] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");

  const loadInvoices = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await api.get("/billing/report-cards/invoices");
      setInvoices(response.data?.data ?? []);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || "Unable to load invoices.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadInvoices(); }, [loadInvoices]);

  const chooseInvoice = (invoice: Invoice) => {
    setSelected(invoice);
    setAmount(String(invoice.amount));
    setExternalReference("");
    setReason("");
    setNotice("");
  };

  const confirmPayment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await api.post("/billing/report-cards/manual-confirm", {
        billingPeriodId: selected._id,
        amount: Number(amount),
        externalReference,
        reason,
      });
      setNotice("Manual payment recorded. Bulk report cards are now unlocked for this term.");
      setSelected(null);
      await loadInvoices();
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || "Payment confirmation failed.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="space-y-6 p-4 md:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Report-card term billing</h1>
          <p className="mt-1 text-sm text-gray-600">Review term invoices and record verified offline payments.</p>
        </div>
        <button onClick={() => void loadInvoices()} disabled={loading} className="rounded-md border px-4 py-2 text-sm font-medium disabled:opacity-50">
          Refresh
        </button>
      </header>

      {notice && <div role="status" className="rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-800">{notice}</div>}
      {error && <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      <section className="overflow-x-auto rounded-lg border bg-white">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-gray-50 text-gray-600">
            <tr>
              <th className="p-3">School</th><th className="p-3">Session / term</th><th className="p-3">Students</th><th className="p-3">Amount</th><th className="p-3">Status</th><th className="p-3">Invoice</th><th className="p-3">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {invoices.map((invoice) => (
              <tr key={invoice._id}>
                <td className="p-3 font-medium text-gray-900">{label(invoice.schoolId)}</td>
                <td className="p-3">{label(invoice.sessionId)} / {label(invoice.termId)}</td>
                <td className="p-3">{invoice.studentCount}</td>
                <td className="p-3">{money(invoice.amount)}</td>
                <td className="p-3"><span className="rounded-full bg-gray-100 px-2 py-1 text-xs">{invoice.status}</span></td>
                <td className="p-3">{invoice.invoiceNumber}</td>
                <td className="p-3">
                  {!["paid", "waived", "cancelled"].includes(invoice.status) ? (
                    <button onClick={() => chooseInvoice(invoice)} className="font-semibold text-cyan-700 hover:underline">Record manual payment</button>
                  ) : <span className="text-gray-400">—</span>}
                </td>
              </tr>
            ))}
            {!loading && invoices.length === 0 && <tr><td colSpan={7} className="p-6 text-center text-gray-500">No report-card invoices found.</td></tr>}
            {loading && <tr><td colSpan={7} className="p-6 text-center text-gray-500">Loading invoices…</td></tr>}
          </tbody>
        </table>
      </section>

      {selected && (
        <section className="max-w-xl rounded-lg border bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold">Confirm offline payment</h2>
          <p className="mt-1 text-sm text-gray-600">{label(selected.schoolId)} · {selected.invoiceNumber} · {money(selected.amount)}</p>
          <form onSubmit={confirmPayment} className="mt-4 space-y-4">
            <label className="block text-sm font-medium">Amount received (NGN)
              <input required type="number" min="1" step="1" value={amount} onChange={(e) => setAmount(e.target.value)} className="mt-1 w-full rounded-md border px-3 py-2" />
            </label>
            <label className="block text-sm font-medium">Bank / transfer / receipt reference
              <input required maxLength={160} value={externalReference} onChange={(e) => setExternalReference(e.target.value)} className="mt-1 w-full rounded-md border px-3 py-2" />
            </label>
            <label className="block text-sm font-medium">Reason / verification note
              <textarea required minLength={5} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} className="mt-1 w-full rounded-md border px-3 py-2" rows={3} />
            </label>
            <p className="text-xs text-amber-700">Confirm only after independently checking that the funds were received. A pending Paystack checkout must be verified before an offline payment can be recorded.</p>
            <div className="flex gap-2">
              <button type="submit" disabled={saving} className="rounded-md bg-cyan-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Recording…" : "Confirm payment"}</button>
              <button type="button" onClick={() => setSelected(null)} disabled={saving} className="rounded-md border px-4 py-2 text-sm">Cancel</button>
            </div>
          </form>
        </section>
      )}
    </main>
  );
}
