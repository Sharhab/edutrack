

  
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

function hexToRgb(value: string) {
  const normalized = value.replace("#", "").trim();
  const expanded = normalized.length === 3
    ? normalized.split("").map((part) => part + part).join("")
    : normalized;
  if (!/^[0-9a-fA-F]{6}$/.test(expanded)) return null;
  return {
    r: parseInt(expanded.slice(0, 2), 16),
    g: parseInt(expanded.slice(2, 4), 16),
    b: parseInt(expanded.slice(4, 6), 16),
  };
}

function blendHex(color: string, target: string, amount: number) {
  const sourceRgb = hexToRgb(color);
  const targetRgb = hexToRgb(target);
  if (!sourceRgb || !targetRgb) return target;
  const channel = (key: "r" | "g" | "b") =>
    Math.round(sourceRgb[key] * amount + targetRgb[key] * (1 - amount))
      .toString(16).padStart(2, "0");
  return `#${channel("r")}${channel("g")}${channel("b")}`;
}

function getBrandPalette(value?: string) {
  const brand = value && hexToRgb(value) ? value : "#12395B";
  return {
    brand,
    soft: blendHex(brand, "#ffffff", 0.10),
    pale: blendHex(brand, "#ffffff", 0.05),
    border: blendHex(brand, "#cbd5e1", 0.32),
  };
}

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
  brandColor = "#12395B",
}: Props) {
  const palette = getBrandPalette(brandColor);
  const brand = palette.brand;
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
  const nextTermResumptionDate = (() => {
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
  const averageScore = Number(summary?.averageScore ?? Number.NaN);
  const overallGrade = Number.isFinite(averageScore) ? (gradingScale.find((band) => averageScore >= band.minScore && averageScore <= band.maxScore)?.grade || "—") : "—";
  const performance = Number.isFinite(averageScore) ? getPerformanceRemark(averageScore) : "Needs Improvement";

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
          --report-brand: ${brand};
          --report-brand-soft: ${palette.soft};
          --report-brand-pale: ${palette.pale};
          --report-brand-border: ${palette.border};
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
          grid-template-columns: 24mm minmax(0, 1fr) 24mm;
          align-items: center;
          box-sizing: border-box;
          padding: 3.5mm 4mm;
          border-bottom: 2px solid ${brand};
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
          background: var(--report-brand-pale);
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
        .report-card-header.no-passport { grid-template-columns:24mm minmax(0,1fr) !important; }
        .report-card-header.no-passport .passport-area { display:none; }
        .passport-area { width:21mm; height:25mm; justify-self:end; display:flex; align-items:center; justify-content:center; overflow:hidden; border:1px solid var(--report-brand-border); border-radius:2mm; background:var(--report-brand-pale); }
        .passport-area img { width:100%; height:100%; object-fit:cover; }
        .passport-placeholder { display:flex; flex-direction:column; align-items:center; gap:1mm; color:#94a3b8; font-size:6px; font-weight:700; text-align:center; }
        .report-summary-strip { display:grid; grid-template-columns:repeat(5,minmax(0,1fr)); gap:1.2mm; }
        .report-summary-metric { min-width:0; padding:1.5mm 1mm; border:1px solid var(--report-brand-border); border-radius:1.5mm; background:var(--report-brand-pale); text-align:center; }
        .report-summary-value { display:block; font-size:11px; line-height:1.1; font-weight:800; overflow-wrap:anywhere; }
        .report-summary-label { display:block; margin-top:.7mm; color:#526579; font-size:5.8px; font-weight:700; text-transform:uppercase; }
        .report-summary-footnote { grid-column:1/-1; margin:0; color:#64748b; font-size:5.8px; text-align:right; }
        .report-performance-analysis { margin-bottom:1.5mm; border:1px solid var(--report-brand-border); border-radius:1.5mm; overflow:hidden; }
        .report-performance-bars { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:1mm 3mm; padding:1.5mm 2mm; }
        .report-card-dense .report-performance-bars { grid-template-columns:repeat(3,minmax(0,1fr)); gap:0.7mm 1.5mm; padding:1mm 1.5mm; }
        .report-card-dense .report-performance-item { grid-template-columns:minmax(0,18mm) minmax(0,1fr) 7mm; gap:0.7mm; font-size:5px; }
        .report-card-dense .report-performance-track { height:1.4mm; }
        .report-performance-item { display:grid; grid-template-columns:minmax(0,35mm) minmax(0,1fr) 9mm; align-items:center; gap:1.2mm; min-width:0; font-size:5.8px; }
        .report-performance-name { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:#334155; }
        .report-performance-track { height:2mm; overflow:hidden; border-radius:3mm; background:var(--report-brand-soft); }
        .report-performance-fill { height:100%; border-radius:inherit; background:var(--report-brand); }
        .report-performance-score { text-align:right; font-weight:700; color:#334155; }
        .report-card-approval-footer { display:grid; grid-template-columns:1fr 22mm 1fr; align-items:end; gap:4mm; margin-top:2mm; padding:1.5mm 3mm 0; }
        .report-card-signature { min-width:0; text-align:center; color:#334155; font-size:6px; font-weight:700; }
        .report-card-signature img { display:block; max-width:28mm; max-height:8mm; margin:0 auto; object-fit:contain; }
        .report-card-signature-space { height:8mm; border-bottom:1px solid #64748b; margin-bottom:1mm; }
        .report-card-school-seal { display:flex; align-items:center; justify-content:center; min-height:16mm; }
        .report-card-school-seal img { width:16mm; height:16mm; object-fit:contain; }
        .report-subject-row-even td { background:#fff !important; }
        .report-subject-row-odd td { background:var(--report-brand-pale) !important; }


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
          border-bottom: 1px solid var(--report-brand-border);
        }

        .section-title-bar {
          width: 3px;
          height: 12px;
          flex-shrink: 0;
          border-radius: 2px;
          background: ${brand};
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
          border: 1px solid var(--report-brand-border);
          box-sizing: border-box;
        }

        .student-info-item {
          min-width: 0;
          padding: 2mm 2.2mm;
          border-right: 1px solid var(--report-brand-border);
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
  opacity: 1 !important;
  visibility: visible !important;
  -webkit-text-fill-color: #172033 !important;
}
.academic-table-wrapper .report-subject-table tbody tr.report-subject-row-even > td {
  background-color: #ffffff !important;
}
.academic-table-wrapper .report-subject-table tbody tr.report-subject-row-odd > td {
  background-color: var(--report-brand-pale) !important;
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
  border: 1px solid var(--report-brand-border);
  text-align: center;
  overflow-wrap: anywhere;
}

.academic-table-wrapper .report-subject-table th {
  font-weight: 700;
  white-space: normal;
  color: #fff;
}

/* Column sizing is owned by the table colgroup. */
.academic-table-wrapper .report-subject-table th:first-child,
.academic-table-wrapper .report-subject-table td:first-child { text-align: center; }
.academic-table-wrapper .report-subject-table th:nth-child(2),
.academic-table-wrapper .report-subject-table td:nth-child(2),
.academic-table-wrapper .report-subject-table th:last-child,
.academic-table-wrapper .report-subject-table td:last-child { text-align: left; }

@media print {
  .academic-table-wrapper .report-subject-table th,
  .academic-table-wrapper .report-subject-table td {
    padding: 2px 3px !important;
    font-size: 7px !important;
    line-height: 1.15 !important;
  }
}
        
.report-attendance-summary {
  display: grid;
  grid-template-columns: 24mm minmax(0, 1fr);
  align-items: center;
  gap: 2mm;
  padding: 1.5mm 2mm;
  font-family: inherit;
}
.report-attendance-percentage {
  min-height: 12mm;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  border: 1px solid;
  background: var(--report-brand-pale);
}
.report-attendance-percentage strong { font-size: 13px; line-height: 1; }
.report-attendance-percentage span {
  margin-top: 1mm;
  font-size: 6px;
  font-weight: 700;
  text-transform: uppercase;
}
.report-attendance-stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1mm 3mm;
}
.report-attendance-stat {
  display: flex;
  justify-content: space-between;
  gap: 1mm;
  padding: 1mm 0;
  border-bottom: 1px solid #e2e8f0;
  font-size: 6.5px;
  line-height: 1.15;
}
.report-attendance-stat strong { white-space: nowrap; }
@media print {
  .report-attendance-summary { padding: 1mm !important; gap: 1mm !important; }
  .report-attendance-percentage { min-height: 10mm !important; }
  .report-attendance-percentage strong { font-size: 10px !important; }
  .report-attendance-stat { font-size: 6px !important; }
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
          border: 1px solid var(--report-brand-border);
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
          background: var(--report-brand-soft);
          border-bottom: 1px solid var(--report-brand-border);
          color: var(--report-brand);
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
          border: 1px solid var(--report-brand-border);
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
          background: var(--report-brand-soft);
        }

        .bottom-grid {
          width: 100%;
          display: grid;
          grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr);
          gap: 2mm;
          margin-bottom: 2mm;
        }

        .next-term-information {
          display: grid;
          gap: 2mm;
          padding: 2mm;
          color: #172033;
          font-size: 6.5px;
          line-height: 1.35;
        }

        .next-term-information > div {
          display: flex;
          flex-direction: column;
          gap: .7mm;
          border-bottom: 1px solid #e2e8f0;
          padding-bottom: 1.2mm;
        }

        .next-term-information strong {
          color: #526579;
          font-size: 5.8px;
          text-transform: uppercase;
        }

        .next-term-information span {
          font-weight: 800;
          overflow-wrap: anywhere;
        }

        .grading-table {
          width: 100%;
          border-collapse: collapse;
          table-layout: fixed;
        }

        .grading-table th,
        .grading-table td {
          border: 1px solid var(--report-brand-border);
          padding: 1.3mm 1mm;
          text-align: center;
          font-size: 5.8px;
          line-height: 1.2;
        }

        .grading-table th {
          background: var(--report-brand-pale);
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
          border-top: 1px solid var(--report-brand-border);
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
            border-bottom: 1px solid var(--report-brand-border);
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
  border-top: 1px solid var(--report-brand-border);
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
  .report-card-dense .academic-table-wrapper .report-subject-table tbody td:nth-child(2) {
    font-weight: 600 !important;
  }

  .report-card-dense .academic-table-wrapper .report-subject-table tbody td:nth-child(n+3) {
    font-size: 5.8px !important;
    font-weight: 600 !important;
    line-height: 1.05 !important;
  }

  .report-card-dense .academic-table-wrapper .report-subject-table tbody td:nth-child(7),
  .report-card-dense .academic-table-wrapper .report-subject-table tbody td:nth-child(8) {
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
  border: 1px solid var(--report-brand-border);
  overflow: hidden;
}

.trait-assessment-heading {
  margin: 0;
  padding: 1.5mm;
  background: var(--report-brand-pale);
  border-bottom: 1px solid var(--report-brand-border);
  color: var(--report-brand);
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
  border: 1px solid var(--report-brand-border);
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
          grid-template-columns: 24mm minmax(0, 1fr) 24mm !important;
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
            height: 3.8mm !important;
            max-height: 3.8mm !important;
          }
          .report-card-dense .academic-table-wrapper .report-subject-table th,
          .report-card-dense .academic-table-wrapper .report-subject-table td {
            height: 3.8mm !important;
            max-height: 3.8mm !important;
            padding: 0.3mm 0.5mm !important;
            font-size: 6.2px !important;
            line-height: 1.08 !important;
            vertical-align: middle !important;
            white-space: nowrap !important;
            overflow: hidden !important;
          }
          .report-card-dense .academic-table-wrapper .report-subject-table td:nth-child(2),
          .report-card-dense .academic-table-wrapper .report-subject-table th:nth-child(2) {
            white-space: normal !important;
            overflow-wrap: anywhere !important;
          }
          .report-card-dense .academic-table-wrapper .report-subject-table thead tr:first-child th {
            font-size: 6.2px !important;
            font-weight: 800 !important;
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
        .report-card-page { padding:7mm 8mm; }
        .report-card-paper { border:.6px solid var(--report-brand-border); border-radius:2mm; padding:1.5mm; }
        @media print {
          .report-card-page { padding:7mm 8mm !important; }
          .report-card-paper { border:.6px solid var(--report-brand-border) !important; border-radius:2mm !important; padding:1.5mm !important; }
          .report-card-header.has-passport { grid-template-columns:22mm minmax(0,1fr) 21mm !important; }
          .report-card-header.no-passport { grid-template-columns:22mm minmax(0,1fr) !important; }
          .report-card-header .logo-area { width:18mm !important; height:18mm !important; }
          .passport-area { width:18mm !important; height:22mm !important; }
          .report-performance-analysis { margin-bottom:.8mm !important; }
          .report-card-dense .report-performance-bars { grid-template-columns:repeat(2,minmax(0,1fr)) !important; gap:.3mm 1mm !important; padding:.5mm 1mm !important; }
          .report-card-dense .report-performance-item { grid-template-columns:minmax(0,27mm) minmax(0,1fr) 7mm !important; font-size:4.8px !important; gap:.6mm !important; }
          .report-performance-bars { gap:.5mm 2mm !important; padding:.8mm 1.2mm !important; }
          .report-performance-item { font-size:5px !important; }
          .report-performance-track { height:1.3mm !important; }
          .report-summary-metric { padding:.8mm !important; }
          .report-summary-value { font-size:8px !important; }
          .report-summary-label,.report-summary-footnote { font-size:4.8px !important; }
          .report-card-approval-footer { margin-top:1mm !important; padding-top:.5mm !important; }
        }
/* Final reference-match print overrides: keep typography legible and zebra rows deterministic. */
@media print {
  @page { size: A4 portrait; margin: 0; }

  .report-card-page {
    width: 210mm !important;
    max-width: 210mm !important;
    height: 297mm !important;
    padding: 7mm 8mm !important;
  }

  .report-card-paper {
    border: 0.6px solid var(--report-brand-border) !important;
    border-radius: 2mm !important;
    padding: 1.5mm !important;
  }

  .report-card-header { min-height: 29mm !important; }
  .school-name { font-size: 20px !important; line-height: 1.08 !important; }
  .school-address, .school-contact, .school-motto { font-size: 8px !important; line-height: 1.2 !important; }
  .report-title { font-size: 11px !important; }
  .section-title-text { font-size: 9px !important; }
  .student-info-label { font-size: 7px !important; }
  .student-info-value { font-size: 8.5px !important; line-height: 1.15 !important; }

  .report-summary-strip {
    grid-template-columns: repeat(5, minmax(0, 1fr)) !important;
    gap: 1.4mm !important;
  }
  .report-summary-metric { padding: 1.8mm 1mm !important; }
  .report-summary-value { font-size: 13px !important; line-height: 1.1 !important; }
  .report-summary-label { font-size: 7px !important; line-height: 1.1 !important; }
  .report-summary-footnote { font-size: 7px !important; }

  .report-box-title {
    min-height: 5.5mm !important;
    padding: 0 2mm !important;
    font-size: 8px !important;
    line-height: 1.1 !important;
  }
  .report-box-body { padding: 1.5mm !important; }

  .academic-section { margin-bottom: 2mm !important; }
  .academic-table-wrapper .report-subject-table th,
  .academic-table-wrapper .report-subject-table td {
    padding: 1.3mm 1mm !important;
    font-size: 8px !important;
    line-height: 1.12 !important;
  }
  .academic-table-wrapper .report-subject-table thead th {
    font-size: 8px !important;
    font-weight: 800 !important;
  }
  .academic-table-wrapper .report-subject-table tbody td:nth-child(2) {
    font-weight: 700 !important;
  }
  .academic-table-wrapper .report-subject-table tbody tr.report-subject-row-even > td {
    background: #ffffff !important;
  }
  .academic-table-wrapper .report-subject-table tbody tr.report-subject-row-odd > td {
    background: var(--report-brand-pale) !important;
  }

  .horizontal-section-row,
  .comments-row { gap: 2mm !important; margin-bottom: 2mm !important; }
  .report-analysis-attendance-row { align-items: start !important; }
  .report-analysis-box,
  .attendance-box { align-self: start !important; min-height: 0 !important; }
  .report-performance-item { font-size: 7.5px !important; }
  .report-performance-name, .report-performance-score { font-size: 7.5px !important; }

  .comment-box { height: auto !important; min-height: 17mm !important; }
  .comment-content { padding: 1.5mm 2mm !important; }
  .comment-label { font-size: 7px !important; }
  .comment-text { font-size: 8px !important; line-height: 1.2 !important; }

  .grading-table th, .grading-table td {
    padding: 1mm 0.8mm !important;
    font-size: 7.5px !important;
    line-height: 1.12 !important;
  }
  .next-term-information { font-size: 8px !important; }
  .next-term-information strong { font-size: 7px !important; }
  .signature-label, .approval-date { font-size: 7px !important; }

  /* 16–25 subjects: retain the single-page guarantee without reducing text to 4–5px. */
  .report-card-dense .report-card-header { min-height: 25mm !important; }
  .report-card-dense .school-name { font-size: 18px !important; }
  .report-card-dense .school-address,
  .report-card-dense .school-contact,
  .report-card-dense .school-motto { font-size: 7px !important; }
  .report-card-dense .report-content { padding: 1mm 2mm !important; }
  .report-card-dense .section-title-text { font-size: 8px !important; }
  .report-card-dense .student-info-label { font-size: 6.5px !important; }
  .report-card-dense .student-info-value { font-size: 7.5px !important; }
  .report-card-dense .academic-table-wrapper .report-subject-table th,
  .report-card-dense .academic-table-wrapper .report-subject-table td {
    height: 4mm !important;
    max-height: 4mm !important;
    padding: 0.45mm 0.6mm !important;
    font-size: 7px !important;
    line-height: 1.05 !important;
  }
  .report-card-dense .academic-table-wrapper .report-subject-table thead th { font-size: 7px !important; }
  .report-card-dense .report-box-title { min-height: 4mm !important; font-size: 6.8px !important; }
  .report-card-dense .report-box-body { padding: 0.8mm !important; }
  .report-card-dense .report-summary-value { font-size: 10px !important; }
  .report-card-dense .report-summary-label,
  .report-card-dense .report-summary-footnote { font-size: 6px !important; }
  .report-card-dense .comment-box { min-height: 14mm !important; }
  .report-card-dense .comment-text { font-size: 6.8px !important; line-height: 1.08 !important; }
  .report-card-dense .grading-table th,
  .report-card-dense .grading-table td { font-size: 6.5px !important; padding: 0.6mm !important; }
}
/* Give the school identity the visual prominence shown in the approved sample. */
.report-card-header.has-passport { grid-template-columns: 28mm minmax(0, 1fr) 22mm !important; }
.report-card-header.no-passport { grid-template-columns: 28mm minmax(0, 1fr) !important; }
.report-card-header .logo-area { width: 24mm !important; height: 24mm !important; min-width: 24mm !important; min-height: 24mm !important; border-width: 1px !important; }
.report-card-header .logo-area img { width: 100% !important; height: 100% !important; object-fit: contain !important; }
.report-card-header .school-heading { padding-left: 1mm !important; padding-right: 1mm !important; }
.report-card-dense .report-card-header.has-passport { grid-template-columns: 27mm minmax(0, 1fr) 20mm !important; }
.report-card-dense .report-card-header.no-passport { grid-template-columns: 27mm minmax(0, 1fr) !important; }
.report-card-dense .report-card-header .logo-area { width: 22mm !important; height: 22mm !important; min-width: 22mm !important; min-height: 22mm !important; }
@media print {
  .report-card-header.has-passport { grid-template-columns: 28mm minmax(0, 1fr) 22mm !important; }
  .report-card-header.no-passport { grid-template-columns: 28mm minmax(0, 1fr) !important; }
  .report-card-header .logo-area { width: 24mm !important; height: 24mm !important; min-width: 24mm !important; min-height: 24mm !important; }
  .report-card-dense .report-card-header .logo-area { width: 22mm !important; height: 22mm !important; min-width: 22mm !important; min-height: 22mm !important; }
}
/* The academic summary is a full-width section, not a half-width flex item. */
.report-academic-summary,
.report-academic-summary.summary-box {
  display: block !important;
  width: 100% !important;
  max-width: none !important;
  min-width: 0 !important;
  align-self: stretch !important;
  box-sizing: border-box !important;
}
.report-academic-summary > .report-box-body {
  display: block !important;
  width: 100% !important;
  min-width: 0 !important;
  box-sizing: border-box !important;
}
.report-academic-summary .report-summary-strip {
  display: grid !important;
  width: 100% !important;
  min-width: 0 !important;
  grid-template-columns: repeat(5, minmax(0, 1fr)) !important;
  gap: 1.4mm !important;
  align-items: stretch !important;
}
.report-academic-summary .report-summary-metric {
  width: auto !important;
  min-width: 0 !important;
  min-height: 12mm;
  display: flex !important;
  flex-direction: column !important;
  align-items: center !important;
  justify-content: center !important;
  box-sizing: border-box !important;
  padding: 1.5mm 1mm !important;
}
.report-academic-summary .report-summary-value {
  max-width: 100%;
  overflow-wrap: anywhere;
  font-size: 12px !important;
  line-height: 1.1 !important;
}
.report-academic-summary .report-summary-label {
  display: block;
  width: 100%;
  font-size: 6.5px !important;
  line-height: 1.15 !important;
  text-align: center;
}
.report-academic-summary .report-summary-footnote {
  grid-column: 1 / -1 !important;
  width: 100%;
  margin: 0 !important;
  text-align: right;
}
@media print {
  .report-academic-summary,
  .report-academic-summary.summary-box { width: 100% !important; align-self: stretch !important; }
  .report-academic-summary .report-summary-strip { width: 100% !important; grid-template-columns: repeat(5, minmax(0, 1fr)) !important; }
  .report-academic-summary .report-summary-metric { min-height: 11mm; padding: 1.2mm 0.8mm !important; }
  .report-academic-summary .report-summary-value { font-size: 11px !important; }
  .report-academic-summary .report-summary-label { font-size: 6px !important; }
  .report-card-dense .report-academic-summary .report-summary-metric { min-height: 9mm; padding: 0.8mm 0.5mm !important; }
  .report-card-dense .report-academic-summary .report-summary-value { font-size: 9px !important; }
  .report-card-dense .report-academic-summary .report-summary-label { font-size: 5.8px !important; }
}
/* Make marks easier to read, especially the CA, exam and total score columns. */
.academic-table-wrapper .report-subject-table tbody td:nth-child(n+3):nth-child(-n+7) {
  font-size: 8.5px !important;
  font-weight: 700 !important;
  line-height: 1.1 !important;
}
.academic-table-wrapper .report-subject-table tbody td:nth-child(7) {
  font-size: 9px !important;
  font-weight: 800 !important;
}
@media print {
  .academic-table-wrapper .report-subject-table tbody td:nth-child(n+3):nth-child(-n+7) { font-size: 8px !important; }
  .academic-table-wrapper .report-subject-table tbody td:nth-child(7) { font-size: 8.5px !important; }
  .report-card-dense .academic-table-wrapper .report-subject-table tbody td:nth-child(n+3):nth-child(-n+7) { font-size: 7.5px !important; font-weight: 700 !important; }
  .report-card-dense .academic-table-wrapper .report-subject-table tbody td:nth-child(7) { font-size: 8px !important; font-weight: 800 !important; }
}
`}

</style>

      <div className={`report-card-page ${isDenseReport ? "report-card-dense" : ""}`} data-subject-count={subjectCount} style={{ "--report-brand": brand, "--report-brand-soft": palette.soft, "--report-brand-pale": palette.pale, "--report-brand-border": palette.border } as React.CSSProperties}>
        <div className="report-card-paper">
          {/* HEADER */}
           
{/* HEADER */}
<div className={`report-card-header ${student?.photo ? "has-passport" : "no-passport"}`}>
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
  <div className="passport-area">
    {student?.photo ? (
      <img src={resolveSchoolLogoUrl(student.photo)} alt="Student passport" />
    ) : (
      <div className="passport-placeholder">
        <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true">
          <circle cx="24" cy="15" r="9" fill={brand} opacity="0.22" />
          <path d="M7 43c1-10 7-15 17-15s16 5 17 15" fill={brand} opacity="0.22" />
        </svg>
        <span>PHOTO</span>
      </div>
    )}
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

            <div className="student-information">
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

            {/* ACADEMIC PERFORMANCE SUMMARY — placed before the subject table to match the approved reference */}
            <div className="report-box summary-box report-academic-summary">
              <div className="report-box-title">Academic Performance Summary</div>
              <div className="report-box-body">
                <ReportCardSummary
                  summary={summary}
                  brandColor={brand}
                  overallGrade={overallGrade}
                />
              </div>
            </div>

            {/* ACADEMIC PERFORMANCE */}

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
                  brandColor={brand}
                />
              </div>
            </div>
            
<div className="horizontal-section-row report-analysis-attendance-row">
  <div className="report-box report-analysis-box">
    {/* PERFORMANCE ANALYSIS — values come from recorded subject totals */}
{results?.some((subject) => subject.total !== null && subject.total !== undefined) && (
  <div className="report-performance-analysis">
    <div className="report-box-title">Performance Analysis</div>
    <div className="report-performance-bars">
      {results.filter((subject) => subject.total !== null && subject.total !== undefined && Number.isFinite(Number(subject.total))).map((subject) => {
        const score = Math.max(0, Math.min(100, Number(subject.total)));
        return (
          <div className="report-performance-item" key={subject._id || subject.subjectCode || subject.subjectName}>
            <span className="report-performance-name">{subject.subjectName}</span>
            <div className="report-performance-track"><div className="report-performance-fill" style={{ width: `${score}%` }} /></div>
            <span className="report-performance-score">{score.toFixed(0)}%</span>
          </div>
        );
      })}
    </div>
  </div>
)}
  </div>
  <div className="report-box attendance-box">
  <div className="report-box-title">Attendance Summary</div>
  <div className="report-box-body">
    <ReportCardAttendance attendance={attendance} brandColor={brand} />
  </div>
</div>
</div>

{/* PSYCHOMOTOR & AFFECTIVE TRAITS */}

{(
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
          traits: traitAssessment?.psychomotor ?? [],
        },
        {
          title: "Affective Traits",
          traits: traitAssessment?.affective ?? [],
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
                    {trait.rating == null ? "—" : `${trait.rating} - ${({
  5: "Excellent",
  4: "Very Good",
  3: "Good",
  2: "Fair",
  1: "Needs Improvement",
} as Record<number, string>)[trait.rating] ?? "—"}`}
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

    {traitAssessment?.teacherComment?.trim() && (
      <div className="trait-teacher-comment">
        <strong>Class Teacher&apos;s Trait Comment:</strong>{" "}
        {traitAssessment.teacherComment}
      </div>
    )}
  </div>
)}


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

              <div className="report-box next-term-box">
                <div className="report-box-title">Next Term Information</div>
                <div className="report-box-body next-term-information">
                  <div><strong>Next Term Begins:</strong> <span>{nextTermResumptionDate || "Not yet announced"}</span></div>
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

    <div className="signature-block">
      <div className="signature-space" />
      <div className="signature-label">Parent / Guardian</div>
    </div>

    {/* Approval date */}
    <div className="approval-date">
      Date: ____________________
    </div>
  </div>
</div>   
              
            </div>

{/* FOOTER */}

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
