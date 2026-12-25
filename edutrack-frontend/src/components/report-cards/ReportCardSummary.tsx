"use client";
import React from "react";
import type { ReportCardSummary as ReportCardSummaryType } from "../../types/report-card";
type GradeBand = { grade: string; minScore: number; maxScore: number; remark: string };
type Props = { summary: ReportCardSummaryType; gradingScale?: GradeBand[]; brandColor?: string };
export default function ReportCardSummary({ summary, gradingScale = [], brandColor = "#0f766e" }: Props) {
  const rawAverage = summary.averageScore;
  const average = rawAverage === null || rawAverage === undefined || rawAverage === "" ? null : Number(rawAverage);
  const grade = average === null || !Number.isFinite(average) ? "—" : gradingScale.find((band) => average >= band.minScore && average <= band.maxScore)?.grade || "—";
  const items = [
    { label: "Overall Average", value: average === null || !Number.isFinite(average) ? "—" : average.toFixed(1) + "%" },
    { label: "Overall Grade", value: grade },
    { label: "Class Position", value: summary.positionLabel || "Not ranked" },
    { label: "Promotion Status", value: "Pending" },
    { label: "Previous Term", value: "—" },
  ];
  return <div className="report-summary-strip" style={{ "--report-brand": brandColor } as React.CSSProperties}>
    {items.map((item) => <div className="report-summary-item" key={item.label}><strong>{item.value}</strong><span>{item.label}</span></div>)}
  </div>;
}
