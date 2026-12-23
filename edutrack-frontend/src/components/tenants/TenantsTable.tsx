
"use client";

import DataTable from "../../components/ui/DataTable";
import Badge from "../../components/ui/Badge";
import EmptyState from "../../components/ui/EmptyState";
import { Tenant } from "../../types/tenant";
import { formatDate } from "../../lib/utils";
import {
  Pencil,
  Trash2,
  Settings,
  ExternalLink,
  KeyRound,
  CalendarDays,
} from "lucide-react";
import PlanBadge from "../../components/tenants/PlanBadge";
import Link from "next/link";

type TenantsTableProps = {
  data: Tenant[];
  onEdit: (tenant: Tenant) => void;
  onDelete: (tenant: Tenant) => void;
  onControl: (tenant: Tenant) => void;
  onResetPassword: (tenant: Tenant) => void;
};

function StatusBadge({ label }: { label: string }) {
  const normalized = label.toLowerCase();

  const variant =
    ["active", "paid", "connected", "verified"].includes(normalized)
      ? "success"
      : [
          "expired",
          "cancelled",
          "inactive",
          "not connected",
          "unverified",
        ].includes(normalized)
        ? "warning"
        : "neutral";

  return (
    <Badge
      label={label.replaceAll("_", " ")}
      variant={variant}
    />
  );
}




function getWhatsAppNumber(phone?: string): string {
  const digits = (phone || "").replace(/\\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("00")) return digits.slice(2);
  if (digits.startsWith("234")) return digits;
  if (digits.startsWith("0") && digits.length === 11) {
    return `234${digits.slice(1)}`;
  }
  if (digits.length === 10) return `234${digits}`;
  return digits;
}
\nfunction getTenantWarnings(row: Tenant): string[] {
  const warnings: string[] = [];
  const now = new Date();

  const paidExpiry = row.subscriptionExpiresAt
    ? new Date(row.subscriptionExpiresAt)
    : null;

  const trialExpiry = row.trialEndsAt
    ? new Date(row.trialEndsAt)
    : null;

  const validDate = (date: Date | null) =>
    date !== null && !Number.isNaN(date.getTime());

  if (
    row.subscriptionStatus === "active" &&
    (!validDate(paidExpiry) || paidExpiry! <= now)
  ) {
    warnings.push(
      validDate(paidExpiry)
        ? "Paid subscription has expired but is still active"
        : "Active subscription has no expiry date"
    );
  }

  if (
    row.subscriptionStatus === "trial" &&
    (!validDate(trialExpiry) || trialExpiry! <= now)
  ) {
    warnings.push(
      validDate(trialExpiry)
        ? "Trial has expired but is still marked as trial"
        : "Trial has no end date"
    );
  }

  if (
    row.subscriptionStatus === "active" &&
    !row.isActive
  ) {
    warnings.push("Paid subscription active but school access is disabled");
  }

  if (
    row.billingStatus === "pending_payment" &&
    row.subscriptionStatus === "active"
  ) {
    warnings.push("Paid subscription active but billing is pending");
  }

  if (
    row.billingStatus === "blocked" &&
    row.isActive
  ) {
    warnings.push("Billing is blocked but school access is enabled");
  }

  if (
    row.subscriptionStatus === "past_due" &&
    row.isActive
  ) {
    warnings.push("Payment is overdue but school access is enabled");
  }

  return warnings;
}


export default function TenantsTable({
  data,
  onEdit,
  onDelete,
  onControl,
  onResetPassword,
}: TenantsTableProps) {
  if (!data.length) {
    return (
      <EmptyState
        title="No tenants found"
        description="No schools match your search. Clear the search or onboard a school."
      />
    );
  }

  return (
    <DataTable
      data={data}
      columns={[
        {
          key: "school",
          title: "School",
          render: (row: Tenant) => (
            <div className="min-w-44">
              <p className="font-semibold capitalize text-white">
                {row.schoolName}
              </p>
              <p className="text-xs text-slate-400">
                {row.email || row.adminEmail || "No email"}
              </p>
              {row.phone ? (
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <span className="text-xs text-slate-400">{row.phone}</span>
                  {getWhatsAppNumber(row.phone) ? (
                    <a
                      href={`https://wa.me/${getWhatsAppNumber(row.phone)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border border-green-500/30 bg-green-500/10 px-2 py-1 text-xs font-medium text-green-300 transition hover:bg-green-500/20"
                      title={`Chat with ${row.schoolName} on WhatsApp`}
                      aria-label={`Open WhatsApp chat with ${row.schoolName} at ${row.phone}`}
                    >
                      WhatsApp
                    </a>
                  ) : null}
                </div>
              ) : (
                <p className="mt-1 text-xs text-slate-500">No phone number registered</p>
              )}
            </div>
          ),
        },
        {
          key: "domain",
          title: "School Domain",
          render: (row: Tenant) =>
            row.domain ? (
              <a
                href={
                  row.domain.startsWith("http")
                    ? row.domain
                    : `https://${row.domain}`
                }
                target="_blank"
                rel="noreferrer"
                className="inline-flex max-w-52 items-center gap-1 break-all text-cyan-300 hover:text-cyan-200"
              >
                {row.domain}
                <ExternalLink size={12} />
              </a>
            ) : (
              <span className="text-slate-500">
                Not configured
              </span>
            ),
        },
        {
          key: "adminName",
          title: "Principal / Admin",
          render: (row: Tenant) =>
            row.principalName || row.adminName || "Not provided",
        },
        {
          key: "plan",
          title: "Plan",
          render: (row: Tenant) => (
            <PlanBadge plan={row.plan} />
          ),
        },
        {
          key: "access",
          title: "Access",
          render: (row: Tenant) => (
            <StatusBadge
              label={row.isActive ? "active" : "inactive"}
            />
          ),
        },
        {
          key: "subscriptionStatus",
          title: "Subscription",
          render: (row: Tenant) => (
            <div className="space-y-1">
              <StatusBadge
                label={row.subscriptionStatus || "unknown"}
              />
              <p className="text-xs text-slate-500">
                {row.billingCycle || "monthly"}
              </p>
            </div>
          ),
        },
        {
          key: "billingStatus",
          title: "Billing",
          render: (row: Tenant) => (
            <StatusBadge
              label={row.billingStatus || "unknown"}
            />
          ),
        },
        {
          key: "trialEndsAt",
          title: "Trial Ends",
          render: (row: Tenant) => (
            <span className="whitespace-nowrap">
              {row.trialEndsAt
                ? formatDate(row.trialEndsAt)
                : "—"}
            </span>
          ),
        },
        {
          key: "subscriptionExpiresAt",
          title: "Subscription Expires",
          render: (row: Tenant) => (
            <span className="whitespace-nowrap">
              {row.subscriptionExpiresAt
                ? formatDate(row.subscriptionExpiresAt)
                : "No expiry set"}
            </span>
          ),
        },
        {
          key: "paystack",
          title: "School Paystack",
          render: (row: Tenant) => (
            <div className="min-w-32 space-y-1">
              <StatusBadge
                label={
                  row.paystackConnected
                    ? "connected"
                    : "not connected"
                }
              />
              {row.paystackConnected && (
                <StatusBadge
                  label={
                    row.paystackVerified
                      ? "verified"
                      : "unverified"
                  }
                />
              )}
              {row.settlementBank && (
                <p className="text-xs text-slate-400">
                  {row.settlementBank}
                </p>
              )}
              {row.accountNumberLast4 && (
                <p className="text-xs text-slate-500">
                  Account ending {row.accountNumberLast4}
                </p>
              )}
            </div>
          ),
        },
        {
          key: "warnings",
          title: "Alerts",
          render: (row: Tenant) => {
            const warnings = getTenantWarnings(row);

            return warnings.length > 0 ? (
              <div className="max-w-64 space-y-1">
                {warnings.map((warning) => (
                  <p
                    key={warning}
                    className="text-xs text-amber-300"
                  >
                    {warning}
                  </p>
                ))}
              </div>
            ) : (
              <span className="text-xs text-slate-500">
                No detected issues
              </span>
            );
          },
        },
        {
          key: "createdAt",
          title: "Registered",
          render: (row: Tenant) => (
            <span className="whitespace-nowrap">
              {row.createdAt
                ? formatDate(row.createdAt)
                : "—"}
            </span>
          ),
        },
        {
          key: "actions",
          title: "Manage",
          render: (row: Tenant) => (
            <div className="flex items-center gap-2">
              <Link
                href={`/super-admin/tenants/${row._id}/academic-periods`}
                className="rounded-xl border border-violet-400/20 bg-violet-500/10 p-2 text-violet-300 transition hover:bg-violet-500/20"
                title="Manage academic sessions and term dates"
                aria-label={`Manage academic dates for ${row.schoolName}`}
              >
                <CalendarDays size={16} />
              </Link>

              <button
                type="button"
                onClick={() => onControl(row)}
                className="rounded-xl border border-cyan-400/20 bg-cyan-500/10 p-2 text-cyan-300 transition hover:bg-cyan-500/20"
                title="Manage access and subscription"
                aria-label={`Manage ${row.schoolName}`}
              >
                <Settings size={16} />
              </button>

              <button
                type="button"
                onClick={() => onResetPassword(row)}
                className="rounded-xl border border-amber-400/20 bg-amber-500/10 p-2 text-amber-300"
                title="Reset school admin password"
                aria-label={`Reset administrator password for ${row.schoolName}`}
              >
                <KeyRound size={16} />
              </button>
              <button
                type="button"
                onClick={() => onEdit(row)}
                className="rounded-xl border border-white/10 bg-white/5 p-2 text-slate-300 transition hover:bg-white/10 hover:text-white"
                title="Edit tenant"
                aria-label={`Edit ${row.schoolName}`}
              >
                <Pencil size={16} />
              </button>

              <button
                type="button"
                onClick={() => onDelete(row)}
                className="rounded-xl border border-red-400/20 bg-red-500/10 p-2 text-red-300 transition hover:bg-red-500/20"
                title="Delete tenant"
                aria-label={`Delete ${row.schoolName}`}
              >
                <Trash2 size={16} />
              </button>
            </div>
          ),
        },
      ]}
    />
  );
}
