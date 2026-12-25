"use client";

import React, { useMemo } from "react";
import type { ReportCardSubject } from "../../types/report-card";
import { formatSubjectName } from "../../lib/report-card/formatSubjectName";

type Props = {
  subjects?: ReportCardSubject[];
  brandColor?: string;
};

const formatMark = (
  value: number | string | null | undefined
): number | string => {
  if (value === null || value === undefined) {
    return "—";
  }

  if (typeof value === "string") {
    const normalized = value.trim();
    return normalized === "" ? "—" : normalized;
  }

  // Do not use a truthy check here: a recorded score of 0 is valid.
  return value;
};

const formatText = (value: string | null | undefined): string => {
  if (typeof value !== "string" || value.trim() === "") {
    return "—";
  }

  return value.trim();
};

export default function ReportCardSubjectTable({
  subjects = [],
  brandColor = "#06b6d4",
}: Props) {
  const safeSubjects = useMemo(
    () =>
      (subjects ?? []).map((subject) => ({
        ...subject,
        grade: formatText(subject.grade),
        remark: formatText(subject.remark),
      })),
    [subjects]
  );

  return (
    <div className="w-full min-w-0 overflow-x-auto border rounded-md print:border-black">
      <table className="w-full min-w-full text-sm border-collapse report-subject-table">
        <colgroup>
          <col style={{ width: "5%" }} /><col style={{ width: "25%" }} />
          <col style={{ width: "7%" }} /><col style={{ width: "7%" }} /><col style={{ width: "10%" }} />
          <col style={{ width: "9%" }} /><col style={{ width: "9%" }} /><col style={{ width: "8%" }} /><col style={{ width: "20%" }} />
        </colgroup>
        <thead
          className="text-white"
          style={{ backgroundColor: brandColor }}
        >
          <tr>
            <th scope="col" rowSpan={2}>S/N</th><th scope="col" rowSpan={2}>Subject</th>
            <th scope="colgroup" colSpan={3}>Continuous Assessment</th>
            <th scope="col" rowSpan={2}>Exam</th><th scope="col" rowSpan={2}>Total</th>
            <th scope="col" rowSpan={2}>Grade</th><th scope="col" rowSpan={2}>Remark</th>
          </tr>
          <tr><th scope="col">CA1</th><th scope="col">CA2</th><th scope="col">Assignment</th></tr>
        </thead>

        <tbody>
          {safeSubjects.length > 0 ? (
            safeSubjects.map((subject, index) => (
              <tr
                key={subject._id || index}
                className="border-b hover:bg-gray-50 print:hover:bg-transparent"
              >
                <td className="p-2 border text-center tabular-nums">{index + 1}</td>
                <td className="p-2 border text-left [overflow-wrap:anywhere]">
                  <div className="font-medium">
                    {formatSubjectName(subject.subjectName)}
                  </div>
                </td>

                <td className="p-2 border text-center tabular-nums whitespace-nowrap">
                  {formatMark(subject.ca1)}
                </td>

                <td className="p-2 border text-center tabular-nums whitespace-nowrap">
                  {formatMark(subject.ca2)}
                </td>

                <td className="p-2 border text-center tabular-nums whitespace-nowrap">
                  {formatMark(subject.assignment)}
                </td>

                <td className="p-2 border text-center font-semibold tabular-nums whitespace-nowrap">
                  {formatMark(subject.exam)}
                </td>

                <td className="p-2 border text-center font-bold tabular-nums whitespace-nowrap">
                  {formatMark(subject.total)}
                </td>

                <td className="p-2 border text-center whitespace-nowrap">
                  <span className="inline-flex min-w-8 justify-center rounded border border-current/20 px-2 py-1 text-xs font-semibold">
                    {subject.grade}
                  </span>
                </td>

                <td className="p-2 border text-left text-sm [overflow-wrap:anywhere]">
                  {subject.remark}
                </td>
              </tr>
            ))
          ) : (
            <tr>
              <td
                colSpan={9}
                className="text-center p-4 text-gray-500"
              >
                No subjects available
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
