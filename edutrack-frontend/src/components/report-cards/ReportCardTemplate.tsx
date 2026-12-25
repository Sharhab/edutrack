

  
"use client";

import React from "react";

import { StudentReportCard } from "../../types/report-card";

import ReportCardSummary from "./ReportCardSummary";
import ReportCardSubjectTable from "./ReportCardSubjectTable";
import ReportCardAttendance from "./ReportCardAttendance";

import { defaultComments } from "../../lib/report-card/pdfTheme";
import { getPerformanceRemark } from "../../lib/report-card/reportCardCalculations";

type Props = {
  data: StudentReportCard;
  schoolName?: string;
  schoolAddress?: string;
  schoolPhone?: string;
  schoolEmail?: string;
  schoolMotto?: string;
  schoolLogo?: string;
  brandColor?: string;
  principalSignature?: string;
schoolStamp?: string;
};

const BACKEND_URL = "https://edutrack-dpui.onrender.com";

function resolveSchoolLogoUrl(logoUrl?: string) {
  if (!logoUrl) return "";

  if (/^https?:\/\//i.test(logoUrl)) {
    return logoUrl;
  }

  return `${BACKEND_URL}${logoUrl.startsWith("/") ? "" : "/"}${logoUrl}`;
}

function getArabicSchoolName(value?: string) {
  if (!value) return "";

  return (
    value.match(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\s]+/)?.[0]
      ?.trim() || ""
  );
}

function getEnglishSchoolName(value?: string) {
  if (!value) return "SCHOOL NAME";

  const arabicName = getArabicSchoolName(value);

  return (
    (arabicName ? value.replace(arabicName, "") : value)
      .replace(/[|•·–—-]+/g, " ")
      .replace(/\s+/g, " ")
      .trim() || value.trim()
  );
}

export default function ReportCardTemplate({
  data,
  schoolName = "SCHOOL NAME",
  schoolAddress,
  schoolPhone,
  schoolEmail,
  schoolMotto,
  schoolLogo,
  principalSignature,
  schoolStamp,
  brandColor = "#0f766e",
}: Props) {
  const {
    student,
    session,
    term,
    results,
    gradingScale = [],
    summary,
    attendance,
    comments,
    traitAssessment,
  } = data;

  // Keep the printed A4 name consistent with the bundle viewer:
  // include first, middle, and last names, omitting only empty values.
  const studentName =
    [student?.firstName, student?.middleName, student?.lastName]
      .map((name) => name?.trim())
      .filter(Boolean)
      .join(" ") || "—";

  const admissionNumber = student?.admissionNumber || "—";
  const className = student?.className || "—";
  const gender = student?.gender || "—";
  const sessionName = session?.name || "—";
  const termName = term?.name || "—";
  const nextTermEndDate = (() => {\n    const value = term?.nextTermEndDate;\n    if (!value) return null;\n    const parsedDate = new Date(value);\n    if (Number.isNaN(parsedDate.getTime())) return null;\n    return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(parsedDate);\n  })();\n  const nextTermResumptionDate = (() => {
    const value = term?.nextTermResumptionDate;
    if (!value) return null;

    const parsedDate = new Date(value);
    if (Number.isNaN(parsedDate.getTime())) return null;

    // Academic dates are calendar dates; format in UTC to prevent
    // timezone conversion from displaying the previous/next day.
    return new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(parsedDate);
  })();
  const subjectCount = Array.isArray(results) ? results.length : 0;
  const isDenseReport = subjectCount > 15;
  const averageScore = Number(summary?.averageScore || 0);
  const performance = getPerformanceRemark(averageScore);

  const teacherComment =
    comments?.classTeacher || getDefaultComment(performance);

  const principalComment = comments?.principal || "";

const arabicSchoolName = getArabicSchoolName(schoolName);
const englishSchoolName = getEnglishSchoolName(schoolName);
  
  return (
    <>
      <style jsx global>{`
        /*
         * SCREEN LAYOUT
         * Responsive on phones, fixed A4 proportions only for printing.
         */

        .report-card-page {
          width: 100%;
          max-width: 210mm;
          min-width: 0;
          height: auto;
          min-height: 0;
          margin: 0 auto;
          padding: 3mm 5mm;
          box-sizing: border-box;
          overflow: visible;
          background: #fff;
        }

        .report-card-paper {
          width: 100%;
          min-width: 0;
          height: auto;
          min-height: 0;
          margin: 0 auto;
          box-sizing: border-box;
          overflow: visible;
        }

        .report-card-header {
          width: 100%;
          min-height: 34mm;
          display: grid;
          grid-template-columns: 28mm minmax(0, 1fr);
          align-items: center;
          box-sizing: border-box;
          padding: 3.5mm 4mm;
          border-bottom: 2px solid ${brandColor};
        }
        .report-card-header {
  min-height: 27mm !important;
  padding: 2mm 3mm !important;
}

        .passport-area {
          width: 23mm;
          height: 27mm;
          box-sizing: border-box;
          border: 1px solid #94a3b8;
          background: #f8fafc;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
        }

        .passport-placeholder {
          text-align: center;
          color: #64748b;
          font-size: 6.5px;
          line-height: 1.4;
          font-weight: 700;
        }

        
.school-heading {
  min-width: 0;
  text-align: center;
  padding: 1.5mm 5mm 0;
}

/* Arabic school name — always first */
.school-arabic-name {
  margin: 0 0 1mm !important;
  color: #172033;
  font-family: "Noto Naskh Arabic", "Amiri", serif;
  font-size: 10px;
  font-weight: 700;
  line-height: 1.2;
  direction: rtl;
  text-align: center;
}

/* English school name */
.school-name {
  margin: 0 !important;
  font-size: 17px;
  line-height: 1.15;
  font-weight: 800;
  text-transform: uppercase;
  overflow-wrap: anywhere;
}

/* Location */
.school-location-name {
  margin: 1px 0 0 !important;
  font-size: 8px;
  font-weight: 700;
  line-height: 1.15;
}

/* Motto and contact */
.school-motto {
  margin: 2px 0 0 !important;
  font-size: 7px;
  line-height: 1.2;
}

.school-contact {
  margin: 2px 0 0 !important;
  font-size: 7px;
  line-height: 1.2;
  overflow-wrap: anywhere;
}


        .school-address {
          margin: 3px 0 0;
          color: #475569;
          font-size: 7.5px;
          line-height: 1.25;
          font-weight: 500;
          overflow-wrap: anywhere;
        }

        .report-title {
          margin: 4px 0 3px;
          color: #172033;
          font-size: 12px;
          line-height: 1.15;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: 0.6px;
        }

        .session-term {
          display: flex;
          justify-content: center;
          align-items: center;
          gap: 15px;
          font-size: 8px;
          line-height: 1.2;
          color: #475569;
        }

        .session-term strong {
          color: #172033;
        }

     .logo-area {
  width: 23mm;
  height: 23mm;
  box-sizing: border-box;
  justify-self: start;
  border: 1px solid #94a3b8;
  background: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}

.logo-area img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}

        .logo-placeholder {
          text-align: center;
          color: #64748b;
          font-size: 6.5px;
          line-height: 1.4;
          font-weight: 700;
        }

        .report-content {
          padding: 3.5mm 4mm 2.5mm;
          box-sizing: border-box;
        }

        .section-title {
          display: flex;
          align-items: center;
          gap: 5px;
          margin: 0 0 2mm;
          padding-bottom: 1mm;
          border-bottom: 1px solid #cbd5e1;
        }

        .section-title-bar {
          width: 3px;
          height: 12px;
          flex-shrink: 0;
          border-radius: 2px;
          background: ${brandColor};
        }

        .section-title-text {
          margin: 0;
          color: #172033;
          font-size: 8.5px;
          line-height: 1;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: 0.4px;
        }

        .student-information {
          width: 100%;
          display: grid;
          grid-template-columns: 2.2fr 1.15fr 0.85fr 0.75fr 1.05fr 1.05fr;
          margin-bottom: 3.5mm;
          border: 1px solid #cbd5e1;
          box-sizing: border-box;
        }

        .student-info-item {
          min-width: 0;
          padding: 2mm 2.2mm;
          border-right: 1px solid #cbd5e1;
          box-sizing: border-box;
        }

        .student-info-item:last-child {
          border-right: 0;
        }

        .student-info-label {
          display: block;
          margin-bottom: 1px;
          color: #64748b;
          font-size: 6px;
          line-height: 1;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.2px;
        }

        .student-info-value {
          display: block;
          color: #172033;
          font-size: 7.5px;
          line-height: 1.2;
          font-weight: 700;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        /* Give the full student name enough room on the A4 information row. */
        .student-name-item .student-info-value {
          white-space: normal;
          overflow: visible;
          text-overflow: clip;
          overflow-wrap: anywhere;
        }

        .academic-section {
          width: 100%;
          margin-bottom: 3.5mm;
          overflow: hidden;
        }

        .academic-table-wrapper {
          width: 100%;
          min-width: 0;
          overflow: hidden;
        }

        .academic-table-wrapper table {
          width: 100% !important;
          margin: 0 !important;
          table-layout: fixed !important;
          border-collapse: collapse !important;
        }

        .academic-table-wrapper th {
          padding: 2.5px 3px !important;
          font-size: 6.7px !important;
          line-height: 1.1 !important;
          white-space: nowrap !important;
        }

        .academic-table-wrapper td {
          padding: 2.5px 3px !important;
          font-size: 6.7px !important;
          line-height: 1.1 !important;
          overflow-wrap: anywhere;
        }
        .academic-table-wrapper .report-subject-table {
  width: 100%;
  table-layout: fixed;
  border-collapse: collapse;
}
.academic-table-wrapper .report-subject-table tbody td {
  color: #172033 !important;
  background-color: #ffffff !important;
  opacity: 1 !important;
  visibility: visible !important;
  -webkit-text-fill-color: #172033 !important;
}

.academic-table-wrapper .report-subject-table tbody td span {
  opacity: 1 !important;
  visibility: visible !important;
  -webkit-text-fill-color: #172033 !important;
}

.academic-table-wrapper .report-subject-table th,
.academic-table-wrapper .report-subject-table td {
  padding: 5px 4px;
  vertical-align: middle;
  border: 1px solid #cbd5e1;
  text-align: center;
  overflow-wrap: anywhere;
}

.academic-table-wrapper .report-subject-table th {
  font-weight: 700;
  white-space: normal;
  color: #fff;
}

.academic-table-wrapper .report-subject-table th:first-child,
.academic-table-wrapper .report-subject-table td:first-child {
  width: 23%;
  text-align: left;
}

.academic-table-wrapper .report-subject-table th:nth-child(2),
.academic-table-wrapper .report-subject-table th:nth-child(3),
.academic-table-wrapper .report-subject-table th:nth-child(5),
.academic-table-wrapper .report-subject-table th:nth-child(6),
.academic-table-wrapper .report-subject-table td:nth-child(2),
.academic-table-wrapper .report-subject-table td:nth-child(3),
.academic-table-wrapper .report-subject-table td:nth-child(5),
.academic-table-wrapper .report-subject-table td:nth-child(6) {
  width: 9%;
}

.academic-table-wrapper .report-subject-table th:nth-child(4),
.academic-table-wrapper .report-subject-table td:nth-child(4) {
  width: 12%;
}

.academic-table-wrapper .report-subject-table th:nth-child(7),
.academic-table-wrapper .report-subject-table td:nth-child(7) {
  width: 9%;
}

.academic-table-wrapper .report-subject-table th:nth-child(8),
.academic-table-wrapper .report-subject-table td:nth-child(8) {
  width: 20%;
}

@media print {
  .academic-table-wrapper .report-subject-table th,
  .academic-table-wrapper .report-subject-table td {
    padding: 2px 3px !important;
    font-size: 7px !important;
    line-height: 1.15 !important;
  }
}
        .horizontal-section-row {
          width: 100%;
          display: grid;
          grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
          gap: 3.5mm;
          margin-bottom: 3.5mm;
        }

        .report-box {
          min-width: 0;
          border: 1px solid #cbd5e1;
          background: #fff;
          box-sizing: border-box;
          overflow: hidden;
        }

        .report-box-title {
          min-height: 6.5mm;
          display: flex;
          align-items: center;
          padding: 0 2.5mm;
          box-sizing: border-box;
          background: #f8fafc;
          border-bottom: 1px solid #cbd5e1;
          color: ${brandColor};
          font-size: 7px;
          line-height: 1.2;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: 0.25px;
        }

        .report-box-body {
          padding: 2mm;
          box-sizing: border-box;
        }

        .summary-box,
        .attendance-box {
          min-width: 0;
          overflow: hidden;
        }

        .comments-row {
          width: 100%;
          display: grid;
          grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
          gap: 3.5mm;
          margin-bottom: 3.5mm;
        }

        .comment-box {
          min-width: 0;
          height: 27mm;
          border: 1px solid #cbd5e1;
          box-sizing: border-box;
          overflow: hidden;
        }

        .comment-content {
          padding: 2mm 2.5mm;
          box-sizing: border-box;
        }

        .comment-label {
          display: block;
          margin-bottom: 1.5mm;
          color: #64748b;
          font-size: 5.8px;
          line-height: 1;
          font-weight: 700;
          text-transform: uppercase;
        }

        .comment-text {
          color: #334155;
          font-size: 6.8px;
          line-height: 1.3;
          min-height: 8mm;
          overflow-wrap: anywhere;
        }

        .writing-lines {
          display: flex;
          flex-direction: column;
          gap: 4.5mm;
          margin-top: 2mm;
        }

        .writing-line {
          width: 100%;
          height: 1px;
          background: #cbd5e1;
        }

        .bottom-grid {
          width: 100%;
          display: grid;
          grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
          gap: 3.5mm;
          margin-bottom: 2mm;
        }

        .grading-table {
          width: 100%;
          border-collapse: collapse;
          table-layout: fixed;
        }

        .grading-table th,
        .grading-table td {
          border: 1px solid #cbd5e1;
          padding: 1.3mm 1mm;
          text-align: center;
          font-size: 5.8px;
          line-height: 1.2;
        }

        .grading-table th {
          background: #f8fafc;
          color: #172033;
          font-weight: 800;
        }

        .approval-area {
          display: grid;
          grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
          gap: 3mm;
          padding: 2.5mm;
          box-sizing: border-box;
        }

        .signature-block {
          min-width: 0;
          text-align: center;
        }

        .signature-space {
          height: 9mm;
          border-bottom: 1px solid #64748b;
          margin-bottom: 1.5mm;
        }

        .principal-signature-space {
  position: relative;
  height: 9mm;
  display: flex;
  align-items: center;
  justify-content: center;
  border-bottom: 1px solid #64748b;
  margin-bottom: 1.5mm;
  overflow: visible;
}

.principal-signature-image {
  display: block;
  max-width: 28mm;
  max-height: 7mm;
  object-fit: contain;
}

.principal-stamp-image {
  position: absolute;
  right: 0;
  top: -2mm;
  width: 10mm;
  height: 10mm;
  object-fit: contain;
  opacity: 0.85;
}

@media print {
  .principal-signature-space {
    height: 5mm !important;
    margin-bottom: 0.8mm !important;
  }

  .principal-signature-image {
    max-width: 22mm !important;
    max-height: 4mm !important;
  }

  .principal-stamp-image {
    width: 8mm !important;
    height: 8mm !important;
    top: -1mm !important;
  }
}

        .signature-label {
          color: #475569;
          font-size: 5.8px;
          line-height: 1.15;
          font-weight: 700;
          text-transform: uppercase;
        }

        .approval-date {
          grid-column: 1 / -1;
          color: #64748b;
          font-size: 5.8px;
          text-align: right;
        }

        .report-footer {
          margin-top: 1.5mm;
          padding-top: 1.5mm;
          border-top: 1px solid #cbd5e1;
        }

        /*
         * PHONE SCREEN LAYOUT
         * These rules apply to on-screen viewing, not printed pages.
         */

        @media screen and (max-width: 700px) {
          .report-card-page {
            padding: 12px !important;
          }

          .report-card-header {
            grid-template-columns: 48px minmax(0, 1fr) 48px !important;
            gap: 8px !important;
            padding: 10px !important;
            min-height: 0 !important;
          }

          .passport-area {
            width: 44px !important;
            height: 54px !important;
          }

          .logo-area {
            width: 44px !important;
            height: 44px !important;
          }

          
.school-heading {
  padding: 0 2px !important;
}

.school-arabic-name {
  font-size: 9px !important;
  margin-bottom: 1px !important;
}


          .school-name {
            font-size: clamp(12px, 3.5vw, 17px) !important;
            overflow-wrap: anywhere !important;
          }

          .school-address {
            font-size: 10px !important;
          }

          .report-title {
            font-size: 11px !important;
          }

          .session-term {
            flex-wrap: wrap !important;
            gap: 4px 10px !important;
          }

          .student-information {
            grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
          }

          /* Keep long first + middle + last names on their own full-width row. */
          .student-name-item {
            grid-column: 1 / -1 !important;
          }

          .student-info-item {
            border-bottom: 1px solid #cbd5e1;
          }

          .horizontal-section-row,
          .comments-row,
          .bottom-grid {
            grid-template-columns: minmax(0, 1fr) !important;
          }

          .academic-table-wrapper {
            overflow-x: auto !important;
            -webkit-overflow-scrolling: touch;
          }

          .academic-table-wrapper table {
            min-width: 520px;
          }
        }

        /*
         * PRINT LAYOUT
         * The outer bundle wrapper controls student page breaks.
         * This template does not force another page break.
         */

       
@media print {
  @page {
    size: A4 portrait;
    margin: 0;
  }

  html,
  body {
    width: 210mm !important;
    margin: 0 !important;
    padding: 0 !important;
    background: #fff !important;
  }

  *,
  *::before,
  *::after {
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
    box-sizing: border-box !important;
  }

  
  .report-card-page {
    width: 210mm !important;
    min-width: 0 !important;
    max-width: 210mm !important;
    height: 297mm !important;
    min-height: 297mm !important;
    max-height: 297mm !important;
    margin: 0 !important;
    padding: 3mm 5mm !important;
    overflow: hidden !important;
    box-sizing: border-box !important;
    break-inside: avoid !important;
    page-break-inside: avoid !important;
  }

  .report-card-paper {
    width: 100% !important;
    height: 100% !important;
    min-height: 0 !important;
    max-height: 100% !important;
    margin: 0 !important;
    padding: 0 !important;
    display: flex !important;
    flex-direction: column !important;
    box-sizing: border-box !important;
    overflow: hidden !important;
    break-inside: avoid !important;
    page-break-inside: avoid !important;
  }

  .report-content {
    flex: 1 1 auto !important;
    min-height: 0 !important;
    padding: 2mm 3mm 3mm !important;
    display: flex !important;
    flex-direction: column !important;
    box-sizing: border-box !important;
    overflow: visible !important;
  }

  .bottom-grid {
    margin-top: 2mm !important;
    margin-bottom: 0 !important;
  }

  .next-term-resumption {
    margin-top: 2mm !important;
  }
  
  .report-card-header {
    min-height: 27mm !important;
    padding: 2mm 3mm !important;
  }

  .section-title {
    margin-bottom: 0.8mm !important;
    padding-bottom: 0.4mm !important;
  }

  .student-information {
    margin-bottom: 1.5mm !important;
  }

  .student-info-item {
    padding: 1mm 1.4mm !important;
  }

  .academic-section {
    margin-bottom: 1.5mm !important;
    overflow: visible !important;
  }
 .next-term-resumption {
  margin-top: 2mm;
  padding: 2mm 1mm;
  border-top: 1px solid #cbd5e1;
  color: #334155;
  font-size: 8px;
  line-height: 1.3;
}

.next-term-resumption strong {
  color: #172033;
}
  .academic-table-wrapper {
    width: 100% !important;
    overflow: visible !important;
  }

  .academic-table-wrapper table {
    display: table !important;
    width: 100% !important;
    min-width: 0 !important;
    table-layout: fixed !important;
    border-collapse: collapse !important;
  }

  .academic-table-wrapper th,
  .academic-table-wrapper td {
    padding: 1.2px 2px !important;
    font-size: 6px !important;
    line-height: 1 !important;
  }

  .horizontal-section-row {
    gap: 1.5mm !important;
    margin-bottom: 1.5mm !important;
  }

  .report-box-title {
    min-height: 4.5mm !important;
    padding: 0 1.5mm !important;
    font-size: 6px !important;
  }

  .report-box-body {
    padding: 1mm !important;
  }

  /* Keep summary and attendance compact so comments and approvals have room. */
  .horizontal-section-row {
    align-items: stretch !important;
    gap: 1mm !important;
    margin-bottom: 1mm !important;
  }

  .summary-box,
  .attendance-box {
    height: auto !important;
    min-height: 0 !important;
    align-self: start !important;
  }

  .summary-box .report-box-body,
  .attendance-box .report-box-body {
    padding: 0.8mm !important;
  }

  .summary-box .grid {
    gap: 0.8mm !important;
  }

  .summary-box .grid > div {
    padding: 1mm !important;
    border-radius: 1mm !important;
  }

  .summary-box .grid p {
    font-size: 5.5px !important;
    line-height: 1.05 !important;
  }

  .summary-box .grid p.text-lg {
    margin-top: 0.4mm !important;
    font-size: 9px !important;
    line-height: 1 !important;
  }

  .attendance-box > .report-box-body > div {
    border-radius: 1mm !important;
  }

  .attendance-box h3 {
    font-size: 7px !important;
    line-height: 1.1 !important;
  }

  .attendance-box p {
    line-height: 1.1 !important;
  }

  .attendance-box .px-4.py-3 {
    padding: 1.2mm 1.5mm !important;
  }

  .attendance-box .grid > div {
    min-height: 0 !important;
    padding: 1mm 1.5mm !important;
  }

  .attendance-box .grid > div p:last-child {
    margin-top: 0.3mm !important;
    font-size: 9px !important;
    line-height: 1 !important;
  }

  .attendance-box .border-t.px-4.py-4 {
    padding: 1.2mm 1.5mm !important;
  }

  .attendance-box .h-2\\.5 {
    height: 1.5mm !important;
  }

  .attendance-box .mt-2.flex.justify-between {
    margin-top: 0.5mm !important;
    font-size: 5px !important;
  }

  .comments-row {
    gap: 1.5mm !important;
    margin-bottom: 1.5mm !important;
  }

  .comment-box {
    height: 19mm !important;
    overflow: hidden !important;
  }

  .comment-content {
    padding: 1mm 1.5mm !important;
  }

  .comment-label {
    margin-bottom: 1mm !important;
  }

  .comment-text {
    min-height: 0 !important;
    font-size: 6.2px !important;
    line-height: 1.2 !important;
  }

  .writing-lines {
    gap: 2mm !important;
    margin-top: 1mm !important;
  }


  .grading-table th,
  .grading-table td {
    padding: 0.7mm 0.6mm !important;
    font-size: 5.2px !important;
    line-height: 1 !important;
  }

  .approval-area {
    padding: 1mm !important;
    gap: 1.5mm !important;
  }

  .signature-space {
    height: 5mm !important;
    margin-bottom: 0.8mm !important;
  }
  .school-motto {
  margin: 2px 0 0;
  color: #475569;
  font-size: 8px;
  font-style: italic;
  line-height: 1.2;
}

.school-contact {
  margin: 2px 0 0;
  color: #475569;
  font-size: 7px;
  line-height: 1.2;
  overflow-wrap: anywhere;
}
  
/* Compact print mode for long subject lists: keep the full report on one A4 sheet. */
  .report-card-dense .report-card-header { min-height: 23mm !important; padding: 1mm 2.5mm !important; }
  .report-card-dense .school-arabic-name { font-size: 8px !important; }
  .report-card-dense .school-name { font-size: 14px !important; }
  .report-card-dense .school-motto,
  .report-card-dense .school-address,
  .report-card-dense .school-contact { font-size: 6px !important; }
  .report-card-dense .report-content { padding: 1mm 2.5mm 1mm !important; }
  .report-card-dense .section-title { margin-bottom: 0.4mm !important; padding-bottom: 0.2mm !important; }
  .report-card-dense .student-information { margin-bottom: 0.8mm !important; }
  .report-card-dense .student-info-item { padding: 0.65mm 1mm !important; }
  .report-card-dense .academic-section { margin-bottom: 0.8mm !important; }
  .report-card-dense .academic-table-wrapper .report-subject-table th,
  .report-card-dense .academic-table-wrapper .report-subject-table td {
    padding: 0.6px 1.2px !important;
    font-size: 5.8px !important;
    line-height: 1.05 !important;
  }

  /* Improve readability of marks, grades and remarks on dense reports. */
  .report-card-dense .academic-table-wrapper .report-subject-table tbody td:first-child {
    font-weight: 600 !important;
  }

  .report-card-dense .academic-table-wrapper .report-subject-table tbody td:nth-child(2),
  .report-card-dense .academic-table-wrapper .report-subject-table tbody td:nth-child(3),
  .report-card-dense .academic-table-wrapper .report-subject-table tbody td:nth-child(4),
  .report-card-dense .academic-table-wrapper .report-subject-table tbody td:nth-child(5),
  .report-card-dense .academic-table-wrapper .report-subject-table tbody td:nth-child(6),
  .report-card-dense .academic-table-wrapper .report-subject-table tbody td:nth-child(7),
  .report-card-dense .academic-table-wrapper .report-subject-table tbody td:nth-child(8) {
    font-size: 5.8px !important;
    font-weight: 600 !important;
    line-height: 1.05 !important;
  }

  .report-card-dense .academic-table-wrapper .report-subject-table tbody td:nth-child(6),
  .report-card-dense .academic-table-wrapper .report-subject-table tbody td:nth-child(7) {
    font-weight: 800 !important;
  }
  .report-card-dense .horizontal-section-row,
  .report-card-dense .comments-row,
  .report-card-dense .bottom-grid { gap: 0.8mm !important; margin-bottom: 0.8mm !important; }
  .report-card-dense .report-box-title { min-height: 3.5mm !important; font-size: 5.4px !important; }
  .report-card-dense .report-box-body { padding: 0.45mm !important; }
  .report-card-dense .horizontal-section-row { gap: 0.6mm !important; margin-bottom: 0.6mm !important; }
  .report-card-dense .summary-box .grid { gap: 0.45mm !important; }
  .report-card-dense .summary-box .grid > div { padding: 0.55mm !important; }
  .report-card-dense .summary-box .grid p { font-size: 4.8px !important; }
  .report-card-dense .summary-box .grid p.text-lg { font-size: 7.5px !important; }
  .report-card-dense .attendance-box .px-4.py-3 { padding: 0.8mm 1mm !important; }
  .report-card-dense .attendance-box .grid > div { min-height: 0 !important; padding: 0.6mm 1mm !important; }
  .report-card-dense .attendance-box .grid > div p:last-child { font-size: 7.5px !important; }
  .report-card-dense .attendance-box .border-t.px-4.py-4 { padding: 0.8mm 1mm !important; }
  .report-card-dense .attendance-box .mt-2.flex.justify-between { display: none !important; }
  .report-card-dense .comment-box { height: 16mm !important; min-height: 16mm !important; }
  .report-card-dense .comment-content { padding: 0.6mm 1mm !important; }
  .report-card-dense .comment-label { margin-bottom: 0.5mm !important; font-size: 5px !important; }
  .report-card-dense .comment-text { font-size: 5.4px !important; line-height: 1.05 !important; }
  .report-card-dense .writing-lines { gap: 1mm !important; margin-top: 0.5mm !important; }
  .report-card-dense .grading-table th,
  .report-card-dense .grading-table td { padding: 0.35mm 0.4mm !important; font-size: 4.6px !important; line-height: 0.95 !important; }
  .report-card-dense .approval-area { padding: 0.6mm !important; gap: 0.8mm !important; }
  .report-card-dense .signature-space,
  .report-card-dense .principal-signature-space { height: 3.5mm !important; margin-bottom: 0.4mm !important; }
  .report-card-dense .signature-label,
  .report-card-dense .approval-date { font-size: 4.8px !important; }
  .report-card-dense .next-term-resumption { margin-top: 0.5mm !important; padding: 0.5mm !important; font-size: 5.5px !important; }

  .report-footer {
  display: none !important;
}


  .report-box,
  .horizontal-section-row,
  .comments-row,
  .bottom-grid,
  .academic-section,
  table {
    break-inside: avoid !important;
    page-break-inside: avoid !important;
  }

  .trait-assessment-section {
  width: 100%;
  margin-bottom: 2mm;
  color: #172033;
  break-inside: avoid;
  page-break-inside: avoid;
}

.trait-assessment-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1.5mm;
}

.trait-assessment-box {
  min-width: 0;
  border: 1px solid #cbd5e1;
  overflow: hidden;
}

.trait-assessment-heading {
  margin: 0;
  padding: 1.5mm;
  background: #f8fafc;
  border-bottom: 1px solid #cbd5e1;
  color: #0f766e;
  font-size: 7px;
  font-weight: 700;
}

.trait-assessment-table {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
}

.trait-assessment-table th,
.trait-assessment-table td {
  padding: 1mm 1.2mm;
  border-bottom: 1px solid #e2e8f0;
  text-align: left;
  font-size: 6.5px;
  line-height: 1.2;
  overflow-wrap: anywhere;
}

.trait-assessment-table th:last-child,
.trait-assessment-table td:last-child {
  width: 42%;
}

.trait-empty {
  margin: 0;
  padding: 1.5mm;
  color: #64748b;
  font-size: 6.5px;
}

.trait-teacher-comment {
  margin-top: 1.5mm;
  padding: 1.5mm;
  border: 1px solid #cbd5e1;
  font-size: 7px;
  line-height: 1.3;
  overflow-wrap: anywhere;
}

@media screen and (max-width: 700px) {
  .trait-assessment-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media print {
  .trait-assessment-section {
    margin-bottom: 1mm !important;
  }

  .trait-assessment-table th,
  .trait-assessment-table td {
    padding: 0.7mm 1mm !important;
    font-size: 5.5px !important;
  }

  .trait-assessment-heading {
    padding: 1mm !important;
    font-size: 6px !important;
  }

  .trait-teacher-comment {
    padding: 1mm !important;
    font-size: 6px !important;
  }
}
  img {
    max-width: 100% !important;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
}


        @page {
          size: A4 portrait;
          margin: 0;
        }

        /* Final print alignment and long-subject safeguards */
        .report-card-header {
          grid-template-columns: 24mm minmax(0, 1fr) !important;
          align-items: center !important;
          min-height: 30mm !important;
          padding: 1.5mm 3mm !important;
          position: relative !important;
        }
        .report-card-header .logo-area {
          width: 19mm !important;
          height: 19mm !important;
          min-width: 19mm !important;
          min-height: 19mm !important;
          align-self: center !important;
          justify-self: start !important;
          margin: 0 !important;
          position: relative !important;
          z-index: 1 !important;
        }
        .report-card-header .school-heading {
          align-self: center !important;
          padding: 0 2mm !important;
          text-align: center !important;
        }
        @media print {
          .report-card-header {
            min-height: 28mm !important;
            padding: 1mm 2.5mm !important;
          }
          .report-card-header .logo-area {
            width: 18mm !important;
            height: 18mm !important;
            min-width: 18mm !important;
            min-height: 18mm !important;
          }
          .report-card-dense .report-card-header {
            min-height: 24mm !important;
          }
          .report-card-dense .report-content {
            padding: 0.8mm 2mm !important;
            gap: 0 !important;
          }
          .report-card-dense .academic-table-wrapper .report-subject-table {
            border-collapse: collapse !important;
            table-layout: fixed !important;
          }
          .report-card-dense .academic-table-wrapper .report-subject-table thead tr,
          .report-card-dense .academic-table-wrapper .report-subject-table tbody tr {
            height: 3.2mm !important;
            max-height: 3.2mm !important;
          }
          .report-card-dense .academic-table-wrapper .report-subject-table th,
          .report-card-dense .academic-table-wrapper .report-subject-table td {
            height: 3.2mm !important;
            max-height: 3.2mm !important;
            padding: 0.15mm 0.45mm !important;
            font-size: 5px !important;
            line-height: 1 !important;
            vertical-align: middle !important;
            white-space: nowrap !important;
            overflow: hidden !important;
          }
          .report-card-dense .academic-table-wrapper .report-subject-table td:first-child {
            white-space: normal !important;
            overflow-wrap: anywhere !important;
          }
          .report-card-dense .academic-section,
          .report-card-dense .section-title,
          .report-card-dense .student-information {
            margin-bottom: 0.5mm !important;
          }
          .report-card-dense .section-title {
            min-height: 2.8mm !important;
            padding-bottom: 0.15mm !important;
          }
          .report-card-dense .section-title-bar {
            height: 2.5mm !important;
          }
          .report-card-dense .student-info-item {
            padding: 0.45mm 0.7mm !important;
          }
          .report-card-dense .student-info-label {
            font-size: 4.5px !important;
          }
          .report-card-dense .student-info-value {
            font-size: 5.5px !important;
          }
          .report-card-dense .horizontal-section-row {
            gap: 0.7mm !important;
            margin: 0 0 0.7mm !important;
          }
          .report-card-dense .report-box-title {
            min-height: 2.8mm !important;
            font-size: 4.8px !important;
          }
          .report-card-dense .report-box-body {
            padding: 0.45mm !important;
          }
          .report-card-dense .summary-box .grid {
            gap: 0.6mm !important;
          }
          .report-card-dense .summary-box .grid > div {
            padding: 0.65mm !important;
            border-radius: 1mm !important;
          }
          .report-card-dense .summary-box .grid p {
            font-size: 5px !important;
            line-height: 1 !important;
          }
          .report-card-dense .summary-box .grid p.text-lg {
            font-size: 8px !important;
            margin-top: 0.3mm !important;
          }
          .report-card-dense .comments-row,
          .report-card-dense .bottom-grid {
            gap: 0.7mm !important;
            margin: 0 0 0.7mm !important;
          }
          .report-card-dense .comment-box {
            height: 10mm !important;
            min-height: 10mm !important;
          }
          .report-card-dense .comment-content {
            padding: 0.45mm 0.7mm !important;
          }
          .report-card-dense .comment-text {
            font-size: 4.8px !important;
            line-height: 1.05 !important;
          }
          .report-card-dense .writing-lines {
            display: none !important;
          }
          .report-card-dense .grading-table th,
          .report-card-dense .grading-table td {
            padding: 0.25mm !important;
            font-size: 4.5px !important;
            line-height: 1 !important;
          }
          .report-card-dense .approval-area {
            padding: 0.4mm !important;
            gap: 0.5mm !important;
          }
          .report-card-dense .signature-space,
          .report-card-dense .principal-signature-space {
            height: 2.5mm !important;
            margin-bottom: 0.25mm !important;
          }
          .report-card-dense .signature-label,
          .report-card-dense .approval-date {
            font-size: 4.4px !important;
          }
          .report-card-dense .next-term-resumption {
            margin-top: 0.4mm !important;
            padding: 0.4mm !important;
            font-size: 4.8px !important;
          }
        }

        .report-card-page { max-width:210mm !important; padding:7mm !important; background:#fff !important; }
        .report-card-paper { border:1px solid #cbd5e1; border-radius:2mm; padding:2.5mm !important; --report-brand:#0f766e; }
        .report-card-header { grid-template-columns:23mm minmax(0,1fr) !important; min-height:25mm !important; border-bottom:0 !important; padding:1.5mm 2mm !important; }
        .report-content { padding:1.5mm 1mm 1mm !important; }
        .section-title { margin:0 0 1mm !important; padding:1.1mm 1.8mm !important; border:0 !important; border-radius:1.2mm; background:var(--report-brand) !important; }
        .section-title-bar { display:none !important; } .section-title-text { color:#fff !important; font-size:7.2px !important; }
        .student-information-wrap { display:grid; grid-template-columns:minmax(0,1fr) 20mm; gap:1.5mm; margin-bottom:1.8mm; }
        .student-information { grid-template-columns:2fr 1.1fr 1fr .8fr 1fr 1fr !important; margin:0 !important; border-radius:1mm; overflow:hidden; }
        .student-info-item { padding:1.3mm 1.5mm !important; border-bottom:1px solid #cbd5e1; } .student-info-label { font-size:5.6px !important; } .student-info-value { font-size:7px !important; }
        .student-passport { width:20mm; height:22mm; border:1px solid #94a3b8; border-radius:1.5mm; overflow:hidden; display:flex; align-items:center; justify-content:center; background:#f8fafc; }
        .student-passport img { width:100%; height:100%; object-fit:cover; } .student-passport-placeholder { display:flex; flex-direction:column; align-items:center; gap:1mm; color:#64748b; font-size:7px; font-weight:700; } .student-passport-placeholder small { font-size:5px; font-weight:500; }
        .reference-summary-section { margin-bottom:1.8mm; } .academic-section { margin-bottom:1.8mm !important; }
        .academic-table-wrapper { overflow:visible !important; border:1px solid #cbd5e1; border-radius:1mm; } .academic-table-wrapper .report-subject-table { table-layout:fixed !important; width:100% !important; }
        .academic-table-wrapper .report-subject-table thead th { background:var(--report-brand) !important; color:#fff !important; font-size:6px !important; padding:1mm .6mm !important; line-height:1.05 !important; }
        .academic-table-wrapper .report-subject-table tbody tr:nth-child(even) td { background:#eef3f8 !important; } .academic-table-wrapper .report-subject-table tbody td { font-size:6.1px !important; line-height:1.08 !important; padding:.65mm .7mm !important; }
        .report-summary-strip { display:grid; grid-template-columns:repeat(5,minmax(0,1fr)); border:1px solid #cbd5e1; border-radius:1mm; overflow:hidden; }
        .report-summary-item { padding:1.4mm .8mm; text-align:center; border-right:1px solid #cbd5e1; min-width:0; } .report-summary-item:last-child { border-right:0; }
        .report-summary-item strong { display:block; color:var(--report-brand); font-size:10px; line-height:1.1; overflow-wrap:anywhere; } .report-summary-item span { display:block; margin-top:.6mm; color:#475569; font-size:5.4px; line-height:1.1; }
        .horizontal-section-row { gap:1.8mm !important; margin-bottom:1.8mm !important; } .report-box { border:1px solid #cbd5e1 !important; border-radius:1.2mm !important; }
        .report-box-title { min-height:5mm !important; padding:0 1.8mm !important; background:var(--report-brand) !important; color:#fff !important; font-size:6.6px !important; } .report-box-body { padding:1.3mm !important; }
        .performance-analysis-box { margin-bottom:1.8mm; } .performance-bar-row { display:grid; grid-template-columns:25mm minmax(0,1fr) 8mm; gap:1mm; align-items:center; margin:.7mm 0; font-size:5.8px; }
        .performance-bar-row span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; } .performance-bar-track { height:2mm; background:#e2e8f0; border-radius:2mm; overflow:hidden; } .performance-bar-track i { display:block; height:100%; border-radius:2mm; } .performance-bar-row b { text-align:right; font-size:5.8px; }
        .comments-row,.bottom-grid { gap:1.8mm !important; margin-bottom:1.8mm !important; } .comment-box { height:19mm !important; border-radius:1.2mm; } .comment-text { font-size:6.1px !important; line-height:1.2 !important; }
        .approval-area { grid-template-columns:repeat(2,minmax(0,1fr)) !important; align-items:end; } .next-term-resumption { display:flex; justify-content:space-between; gap:3mm; padding:1.4mm 2mm !important; border:1px solid #cbd5e1; border-radius:1mm; font-size:6px !important; }
        .report-footer { display:flex; justify-content:space-between; gap:2mm; margin-top:1.5mm; padding:1.2mm 2mm; color:#475569; border-top:1px solid #cbd5e1; font-size:5.5px; } .report-muted { color:#64748b; font-size:6px; }
        @media print { @page { size:A4 portrait; margin:7mm !important; } .report-card-page { width:196mm !important; max-width:196mm !important; min-height:283mm !important; padding:0 !important; margin:0 auto !important; overflow:hidden !important; } .report-card-paper { height:100% !important; max-height:100% !important; overflow:hidden !important; } .academic-table-wrapper .report-subject-table thead th { font-size:5.7px !important; padding:.65mm .45mm !important; } .academic-table-wrapper .report-subject-table tbody td { font-size:5.8px !important; padding:.48mm .55mm !important; line-height:1.02 !important; } .report-summary-item { padding:1mm .5mm !important; } .report-summary-item strong { font-size:9px !important; } .report-summary-item span { font-size:5px !important; } .report-box-title { min-height:4.5mm !important; } .comment-box { height:17mm !important; } .signature-space,.principal-signature-space { height:5mm !important; } }
      `}</style>

      <div className={`report-card-page ${isDenseReport ? "report-card-dense" : ""}`} data-subject-count={subjectCount}>
        <div className="report-card-paper" style={{ "--report-brand": brandColor } as React.CSSProperties}>
          {/* HEADER */}
           
{/* HEADER */}
<div className="report-card-header">
  {/* SCHOOL LOGO */}
  <div className="logo-area">
    {schoolLogo ? (
      <img
        src={resolveSchoolLogoUrl(schoolLogo)}
        alt="School logo"
      />
    ) : (
      <div className="logo-placeholder">
        SCHOOL LOGO
      </div>
    )}
  </div>

  {/* SCHOOL IDENTITY */}
  <div className="school-heading">
    {arabicSchoolName && (
      <h2
        className="school-arabic-name"
        lang="ar"
        dir="rtl"
      >
        {arabicSchoolName}
      </h2>
    )}

    <h1 className="school-name">
      {englishSchoolName}
    </h1>

    {schoolMotto && (
      <p className="school-motto">{schoolMotto}</p>
    )}

    {schoolAddress && (
      <p className="school-address">{schoolAddress}</p>
    )}

    {(schoolPhone || schoolEmail) && (
      <p className="school-contact">
        {[schoolPhone, schoolEmail].filter(Boolean).join(" | ")}
      </p>
    )}

    <h2 className="report-title">
      STUDENT REPORT CARD
    </h2>

    <div className="session-term">
      <span>
        <strong>Session:</strong> {sessionName}
      </span>

      <span>
        <strong>Term:</strong> {termName}
      </span>
    </div>
  </div>
</div>
          

          <div className="report-content">
            {/* STUDENT INFORMATION */}

            <div className="section-title">
              <span className="section-title-bar" />
              <h3 className="section-title-text">
                Student Information
              </h3>
            </div>

            <div className="student-information-wrap">\n            <div className="student-information">
              <div className="student-info-item student-name-item">
                <span className="student-info-label">Student Name</span>
                <span className="student-info-value">{studentName}</span>
              </div>

              <div className="student-info-item">
                <span className="student-info-label">Admission No.</span>
                <span className="student-info-value">{admissionNumber}</span>
              </div>

              <div className="student-info-item">
                <span className="student-info-label">Class</span>
                <span className="student-info-value">{className}</span>
              </div>

              <div className="student-info-item">
                <span className="student-info-label">Gender</span>
                <span className="student-info-value">{gender}</span>
              </div>

              <div className="student-info-item">
                <span className="student-info-label">Session</span>
                <span className="student-info-value">{sessionName}</span>
              </div>

              <div className="student-info-item">
                <span className="student-info-label">Term</span>
                <span className="student-info-value">{termName}</span>
              </div>
            </div>
            <div className="student-passport">
              {student?.photo ? <img src={resolveSchoolLogoUrl(student.photo)} alt="Student passport" /> :
                <div className="student-passport-placeholder"><span>PHOTO</span><small>Not provided</small></div>}
            </div>
            </div>

            {/* ACADEMIC PERFORMANCE */}

            <div className="reference-summary-section">
              <div className="section-title"><h3 className="section-title-text">Academic Performance Summary</h3></div>
              <ReportCardSummary summary={summary} gradingScale={gradingScale} brandColor={brandColor} />
            </div>

            <div className="academic-section">
              <div className="section-title">
                <span className="section-title-bar" />
                <h3 className="section-title-text">
                  Academic Performance
                </h3>
              </div>

              <div className="academic-table-wrapper">
                <ReportCardSubjectTable
                  subjects={results}
                  brandColor={brandColor}
                />
              </div>
            </div>
             {/* PSYCHOMOTOR & AFFECTIVE TRAITS */}

{traitAssessment && (
  <div className="trait-assessment-section">
    <div className="section-title">
      <span className="section-title-bar" />
      <h3 className="section-title-text">
        Psychomotor & Affective Development
      </h3>
    </div>

    <div className="trait-assessment-grid">
      {[
        {
          title: "Psychomotor Skills",
          traits: traitAssessment.psychomotor ?? [],
        },
        {
          title: "Affective Traits",
          traits: traitAssessment.affective ?? [],
        },
      ].map((group) => (
        <div
          key={group.title}
          className="trait-assessment-box"
        >
          <h4 className="trait-assessment-heading">
            {group.title}
          </h4>

          {group.traits.length > 0 ? (
            <table className="trait-assessment-table">
              <thead>
                <tr>
                  <th>Trait</th>
                  <th>Rating</th>
                </tr>
              </thead>

              <tbody>
                {group.traits.map((trait) => (
                  <tr key={trait.traitKey}>
                    <td>{trait.traitName}</td>
                    <td>
                    {trait.rating} -{" "}
{(
  {
    5: "Excellent",
    4: "Very Good",
    3: "Good",
    2: "Fair",
    1: "Needs Improvement",
  } as Record<number, string>
)[trait.rating] ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="trait-empty">
              No assessment recorded.
            </p>
          )}
        </div>
      ))}
    </div>

    {traitAssessment.teacherComment?.trim() && (
      <div className="trait-teacher-comment">
        <strong>Class Teacher&apos;s Trait Comment:</strong>{" "}
        {traitAssessment.teacherComment}
      </div>
    )}
  </div>
)}


            {/* PERFORMANCE SUMMARY + ATTENDANCE */}

            <div className="horizontal-section-row">
              <div className="report-box performance-analysis-box">
                <div className="report-box-title">Performance Analysis</div>
                <div className="report-box-body">
                  {(results || []).filter((item) => item.total !== null && Number.isFinite(Number(item.total))).slice(0, 8).map((item) => (
                    <div className="performance-bar-row" key={item._id || item.subjectCode || item.subjectName}>
                      <span>{item.subjectName}</span>
                      <div className="performance-bar-track"><i style={{ width: Math.max(0, Math.min(100, Number(item.total))) + "%", backgroundColor: brandColor }} /></div>
                      <b>{Number(item.total)}%</b>
                    </div>
                  ))}
                  {!(results || []).some((item) => item.total !== null && Number.isFinite(Number(item.total))) && <p className="report-muted">No scored subjects available.</p>}
                </div>
              </div>

              <div className="report-box attendance-box">
                <div className="report-box-title">Attendance</div>

                <div className="report-box-body">
                  <ReportCardAttendance
                    attendance={attendance}
                    brandColor={brandColor}
                  />
                </div>
              </div>
            </div>

            {/* COMMENTS */}

            <div className="comments-row">
              <div className="comment-box">
                <div className="report-box-title">
                  Class Teacher&apos;s Comment
                </div>

                <div className="comment-content">
                  <span className="comment-label">Assessment</span>
                  <div className="comment-text">{teacherComment}</div>

                  <div className="writing-lines">
                    <div className="writing-line" />
                    <div className="writing-line" />
                  </div>
                </div>
              </div>

              <div className="comment-box">
                <div className="report-box-title">
                  Principal&apos;s Comment
                </div>

                <div className="comment-content">
                  <span className="comment-label">Official Comment</span>
                  <div className="comment-text">{principalComment}</div>

                  <div className="writing-lines">
                    <div className="writing-line" />
                    <div className="writing-line" />
                  </div>
                </div>
              </div>
            </div>

            {/* GRADING + APPROVAL */}

            <div className="bottom-grid">
              <div className="report-box">
                <div className="report-box-title">Grading Scale</div>

                <div className="report-box-body">
                  <table className="grading-table">
                    <thead>
                      <tr>
                        <th>Grade</th>
                        <th>Score</th>
                        <th>Meaning</th>
                      </tr>
                    </thead>

                    <tbody>
                      {gradingScale.length > 0 ? (
                        [...gradingScale]
                          .sort((a, b) => a.minScore - b.minScore)
                          .map((band) => (
                            <tr key={band.grade}>
                              <td>{band.grade}</td>
                              <td>{band.minScore}–{band.maxScore}</td>
                              <td>{band.remark}</td>
                            </tr>
                          ))
                      ) : (
                        <tr>
                          <td colSpan={3}>No grading scale configured</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

           <div className="report-box">
  <div className="report-box-title">Approval</div>

  <div className="approval-area">
    {/* Principal signature and school stamp */}
    <div className="signature-block principal-approval">
      <div className="principal-signature-space">
        {principalSignature && (
          <img
            src={principalSignature}
            alt="Principal signature"
            className="principal-signature-image"
          />
        )}

        {schoolStamp && (
          <img
            src={schoolStamp}
            alt="Official school stamp"
            className="principal-stamp-image"
          />
        )}
      </div>

      <div className="signature-label">Principal</div>
    </div>
    <div className="signature-block parent-approval">
      <div className="signature-space" />
      <div className="signature-label">Parent / Guardian</div>
    </div>
    <div className="approval-date">Date: ____________________</div>
  </div>
</div>   
              
            </div>

           {/* NEXT TERM RESUMPTION */}

<div className="next-term-resumption">
  <strong>Next Term Begins:</strong>{" "}
  {nextTermResumptionDate || "Not yet announced"}
  <span className="next-term-end"><strong>Next Term Ends:</strong> {nextTermEndDate || "Not yet announced"}</span>
</div>

{/* FOOTER */}
            <div className="report-footer">
              <span>EduTrack · Smart School Management</span>
              <span>Official school report · Keep for your records</span>
            </div>

          </div>
        </div>
      </div>
    </>
  );
}

/* DEFAULT TEACHER COMMENT */

function getDefaultComment(performance: string) {
  switch (performance) {
    case "Excellent":
      return defaultComments.excellent;
    case "Very Good":
      return defaultComments.veryGood;
    case "Good":
      return defaultComments.good;
    case "Fair":
      return defaultComments.fair;
    default:
      return defaultComments.poor;
  }
}
