"use client";

import DataTable from "../../components/ui/DataTable";
import EmptyState from "../../components/ui/EmptyState";
import Badge from "../../components/ui/Badge";
import { AttendanceRecord } from "../../types/attendance";
import { formatDate } from "../../lib/utils";

type AttendanceTableProps = {
  data?: AttendanceRecord[];
  onDelete?: (record: AttendanceRecord) => void;
  deletingId?: string | null;
};

export default function AttendanceTable({
  data = [],
  onDelete,
  deletingId = null,
}: AttendanceTableProps) {
  if (!data.length) {
    return (
      <EmptyState
        title="No attendance records found"
        description="Attendance records will appear here when available."
      />
    );
  }

  return (
    <DataTable
      data={data}
      columns={[
        {
          key: "student",
          title: "Student",
          render: (row) => (
            <div>
              <p className="font-semibold text-white">
                {row.studentName || "-"}
              </p>
              <p className="text-xs text-slate-400">
                {row.className || row.classId || "-"}
              </p>
            </div>
          ),
        },
        {
          key: "date",
          title: "Date",
          render: (row) => formatDate(row.date),
        },
        {
          key: "status",
          title: "Status",
          render: (row) => (
            <Badge
              label={row.status}
              variant={row.status === "present" ? "success" : "warning"}
            />
          ),
        },
        {
          key: "teacher",
          title: "Teacher",
          render: (row) => row.teacherName || "-",
        },
        {
          key: "createdAt",
          title: "Logged",
          render: (row) => formatDate(row.createdAt),
        },
        ...(onDelete
          ? [
              {
                key: "actions",
                title: "Actions",
                render: (row: AttendanceRecord) => (
                  <button
                    type="button"
                    onClick={() => onDelete(row)}
                    disabled={deletingId === row._id}
                    className="rounded-lg border border-red-400/30 px-3 py-2 text-xs font-semibold text-red-300 transition hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-50"
                    aria-label={`Delete attendance for ${row.studentName}`}
                  >
                    {deletingId === row._id ? "Deleting..." : "Delete"}
                  </button>
                ),
              },
            ]
          : []),
      ]}
    />
  );
}
