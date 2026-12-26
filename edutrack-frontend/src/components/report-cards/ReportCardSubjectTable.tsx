"use client";

import React, { useMemo } from "react";
import type { ReportCardSubject } from "../../types/report-card";
import { formatSubjectName } from "../../lib/report-card/formatSubjectName";

type Props = { subjects?: ReportCardSubject[]; brandColor?: string };

const formatMark = (value: number | string | null | undefined): number | string => {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "string") return value.trim() === "" ? "—" : value.trim();
  return value;
};

const formatText = (value: string | null | undefined): string =>
  typeof value === "string" && value.trim() !== "" ? value.trim() : "—";

const cellBase: React.CSSProperties = {
  border: "1px solid color-mix(in srgb, var(--report-brand, #12395B) 32%, #cbd5e1)",
  padding: "3px 4px",
  lineHeight: 1.12,
  verticalAlign: "middle",
  fontSize: "8px",
  color: "#172033",
};

export default function ReportCardSubjectTable({ subjects = [], brandColor = "#12395B" }: Props) {
  const safeSubjects = useMemo(
    () => (subjects ?? []).map((subject) => ({
      ...subject,
      grade: formatText(subject.grade),
      remark: formatText(subject.remark),
    })),
    [subjects]
  );

  const headerCell: React.CSSProperties = {
    ...cellBase,
    borderColor: `color-mix(in srgb, ${brandColor} 55%, #7892aa)`,
    color: "#ffffff",
    backgroundColor: brandColor,
    fontSize: "8px",
    fontWeight: 800,
    textAlign: "center",
    padding: "4px 3px",
    lineHeight: 1.05,
  };

  return (
    <div className="w-full min-w-0 overflow-hidden border rounded-md print:border-black">
      <table
        className="w-full min-w-full border-collapse report-subject-table"
        style={{ width: "100%", tableLayout: "fixed", borderCollapse: "collapse" }}
      >
        <colgroup>
          <col style={{ width: "4%" }} />
          <col style={{ width: "25%" }} />
          <col style={{ width: "7%" }} />
          <col style={{ width: "7%" }} />
          <col style={{ width: "10%" }} />
          <col style={{ width: "8%" }} />
          <col style={{ width: "8%" }} />
          <col style={{ width: "8%" }} />
          <col style={{ width: "23%" }} />
        </colgroup>
        <thead>
          <tr>
            <th scope="col" rowSpan={2} style={headerCell}>S/N</th>
            <th scope="col" rowSpan={2} style={{ ...headerCell, textAlign: "left", paddingLeft: "7px" }}>Subject</th>
            <th scope="colgroup" colSpan={3} style={headerCell}>Continuous Assessment</th>
            <th scope="col" rowSpan={2} style={headerCell}>Exam</th>
            <th scope="col" rowSpan={2} style={headerCell}>Total</th>
            <th scope="col" rowSpan={2} style={headerCell}>Grade</th>
            <th scope="col" rowSpan={2} style={{ ...headerCell, textAlign: "left", paddingLeft: "7px" }}>Remark</th>
          </tr>
          <tr>
            <th scope="col" style={headerCell}>CA1</th>
            <th scope="col" style={headerCell}>CA2</th>
            <th scope="col" style={headerCell}>Assignment</th>
          </tr>
        </thead>
        <tbody>
          {safeSubjects.length > 0 ? safeSubjects.map((subject, index) => {
            const bodyCell: React.CSSProperties = {
              ...cellBase,
              backgroundColor: index % 2 === 0 ? "#ffffff" : `color-mix(in srgb, ${brandColor} 7%, white)`,
            };
            return (
              <tr key={subject._id || index} className={index % 2 === 0 ? "report-subject-row-even" : "report-subject-row-odd"}>
                <td style={{ ...bodyCell, textAlign: "center", fontWeight: 700, whiteSpace: "nowrap" }}>{index + 1}.</td>
                <td style={{ ...bodyCell, textAlign: "left", paddingLeft: "7px", fontWeight: 700, overflowWrap: "anywhere" }}>
                  {formatSubjectName(subject.subjectName)}
                </td>
                <td style={{ ...bodyCell, textAlign: "center", whiteSpace: "nowrap" }}>{formatMark(subject.ca1)}</td>
                <td style={{ ...bodyCell, textAlign: "center", whiteSpace: "nowrap" }}>{formatMark(subject.ca2)}</td>
                <td style={{ ...bodyCell, textAlign: "center", whiteSpace: "nowrap" }}>{formatMark(subject.assignment)}</td>
                <td style={{ ...bodyCell, textAlign: "center", whiteSpace: "nowrap", fontWeight: 600 }}>{formatMark(subject.exam)}</td>
                <td style={{ ...bodyCell, textAlign: "center", whiteSpace: "nowrap", fontWeight: 800 }}>{formatMark(subject.total)}</td>
                <td style={{ ...bodyCell, textAlign: "center", whiteSpace: "nowrap", fontWeight: 800 }}>{subject.grade}</td>
                <td style={{ ...bodyCell, textAlign: "left", paddingLeft: "7px", overflowWrap: "anywhere" }}>{subject.remark}</td>
              </tr>
            );
          }) : (
            <tr><td colSpan={9} style={{ ...cellBase, textAlign: "center", padding: "8px", color: "#64748b" }}>No subjects available</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
