"use client";

import React from "react";
import { AttendanceSummary } from "../../types/report-card";

type Props = {
  attendance: AttendanceSummary;
  brandColor?: string;
};

export default function ReportCardAttendance({
  attendance,
  brandColor = "#12395B",
}: Props) {
  const total = Math.max(0, Number(attendance?.total ?? 0));
  const present = Math.max(0, Number(attendance?.present ?? 0));
  const absent = Math.max(0, Number(attendance?.absent ?? 0));
  const late = Math.max(0, Number(attendance?.late ?? 0));
  const calculated = total > 0 ? Math.round((present / total) * 100) : 0;
  const supplied = Number(attendance?.percentage);
  const percentage = Math.max(0, Math.min(100, Number.isFinite(supplied) ? supplied : calculated));
  const stats = [
    ["Total School Days", total],
    ["Days Present", present],
    ["Days Absent", absent],
    ["Late Coming", late],
  ] as const;

  return (
    <div className="report-attendance-summary" style={{ color: "#172033" }}>
      <div className="report-attendance-percentage" style={{ borderColor: "var(--report-brand-border, #aab9c9)" }}>
        <strong style={{ color: brandColor }}>{percentage}%</strong>
        <span>Attendance</span>
      </div>
      <div className="report-attendance-stats">
        {stats.map(([label, value]) => (
          <div className="report-attendance-stat" key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}
