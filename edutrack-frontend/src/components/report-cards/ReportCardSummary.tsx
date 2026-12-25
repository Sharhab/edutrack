"use client";

import React from "react";
import type { ReportCardSummary as ReportCardSummaryType } from "../../types/report-card";

type Props = { summary: ReportCardSummaryType; brandColor?: string; overallGrade?: string };

export default function ReportCardSummary({ summary, brandColor = "#12395B", overallGrade = "—" }: Props) {
  const formatScore = (value: number | string | null | undefined) => {
    if (value === null || value === undefined || value === "") return "—";
    const number = Number(value);
    return Number.isFinite(number) ? number.toFixed(1) : String(value);
  };

  // Promotion and prior-term comparison are intentionally not inferred:
  // this report payload currently has no authoritative fields for either.
  const cards = [
    { title: "Overall Average", value: summary.averageScore == null ? "—" : `${formatScore(summary.averageScore)}%` },
    { title: "Overall Grade", value: overallGrade },
    { title: "Class Position", value: summary.positionLabel || "Not ranked" },
    { title: "Promotion Status", value: "Pending" },
    { title: "Previous Term", value: "—" },
  ];

  return (
    <div className="report-summary-strip">
      {cards.map((card) => (
        <div key={card.title} className="report-summary-metric">
          <span className="report-summary-value" style={{ color: brandColor }}>{card.value}</span>
          <span className="report-summary-label">{card.title}</span>
        </div>
      ))}
      <p className="report-summary-footnote">
        Subjects scored: {summary.subjectsCount ?? 0} / {summary.subjectsOffered ?? summary.subjectsCount ?? 0}
        {summary.rankedStudents ? ` · Students ranked: ${summary.rankedStudents}` : ""}
      </p>
    </div>
  );
}
