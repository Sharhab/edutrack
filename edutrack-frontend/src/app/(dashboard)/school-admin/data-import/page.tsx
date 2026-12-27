"use client";

import { useState } from "react";
import api from "../../../../lib/axios";
import { AlertCircle, CheckCircle2, FileSpreadsheet, Loader2, Upload, Download } from "lucide-react";

type ImportRow = {
  rowNumber: number;
  firstName: string;
  lastName: string;
  middleName?: string;
  admissionNumber: string;
  admissionNumberGenerated: boolean;
  gender: string;
  dateOfBirth: string;
  className: string;
  classId: string | null;
  matchedClassName: string;
  phone?: string;
  email?: string;
  status: "ready" | "incomplete" | "invalid" | "duplicate";
  warnings: string[];
};

type ImportSummary = {
  headers: string[];
  total: number;
  ready: number;
  incomplete: number;
  invalid: number;
  duplicates: number;
};

type ImportResult = {
  created: number;
  failed: number;
  loginAccountsNote: string;
  results: Array<{ rowNumber: number | null; student?: string; error?: string; admissionNumber?: string }>;
};


function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeStoredZip(files: Array<{ name: string; content: string }>) {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;
  const write16 = (view: DataView, at: number, value: number) => view.setUint16(at, value, true);
  const write32 = (view: DataView, at: number, value: number) => view.setUint32(at, value, true);
  for (const file of files) {
    const name = encoder.encode(file.name);
    const data = encoder.encode(file.content);
    const crc = crc32(data);
    const local = new Uint8Array(30 + name.length + data.length);
    const lv = new DataView(local.buffer);
    write32(lv, 0, 0x04034b50); write16(lv, 4, 20); write16(lv, 6, 0x0800);
    write16(lv, 8, 0); write16(lv, 10, 0); write16(lv, 12, 0);
    write32(lv, 14, crc); write32(lv, 18, data.length); write32(lv, 22, data.length);
    write16(lv, 26, name.length); write16(lv, 28, 0);
    local.set(name, 30); local.set(data, 30 + name.length);
    localParts.push(local);
    const central = new Uint8Array(46 + name.length);
    const cv = new DataView(central.buffer);
    write32(cv, 0, 0x02014b50); write16(cv, 4, 20); write16(cv, 6, 20);
    write16(cv, 8, 0x0800); write16(cv, 10, 0); write16(cv, 12, 0); write16(cv, 14, 0);
    write32(cv, 16, crc); write32(cv, 20, data.length); write32(cv, 24, data.length);
    write16(cv, 28, name.length); write16(cv, 30, 0); write16(cv, 32, 0);
    write16(cv, 34, 0); write16(cv, 36, 0); write32(cv, 38, 0); write32(cv, 42, offset);
    central.set(name, 46); centralParts.push(central);
    offset += local.length;
  }
  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  write32(ev, 0, 0x06054b50); write16(ev, 4, 0); write16(ev, 6, 0);
  write16(ev, 8, files.length); write16(ev, 10, files.length);
  write32(ev, 12, centralSize); write32(ev, 16, offset); write16(ev, 20, 0);
  const totalSize = offset + centralSize + end.length;
  const combined = new Uint8Array(totalSize);
  let cursor = 0;
  for (const part of [...localParts, ...centralParts, end]) { combined.set(part, cursor); cursor += part.length; }
  return new Blob([combined.buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

function xmlEscape(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

function worksheetXml(rows: string[][]) {
  const column = (index: number) => {
    let value = index + 1, label = "";
    while (value) { const remainder = (value - 1) % 26; label = String.fromCharCode(65 + remainder) + label; value = Math.floor((value - 1) / 26); }
    return label;
  };
  const body = rows.map((row, rowIndex) => {
    const cells = row.map((value, colIndex) => {
      const ref = column(colIndex) + (rowIndex + 1);
      const style = rowIndex === 0 ? ' s="1"' : "";
      return '<c r="' + ref + '" t="inlineStr"' + style + '><is><t>' + xmlEscape(value) + '</t></is></c>';
    }).join("");
    return '<row r="' + (rowIndex + 1) + '">' + cells + '</row>';
  }).join("");
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="5" width="22" customWidth="1"/></cols><sheetData>' + body + '</sheetData><autoFilter ref="A1:E' + rows.length + '"/></worksheet>';
}

function downloadStudentRegisterWorkbook() {
  const firstNames = ["Amina", "Musa", "Zainab", "Ibrahim", "Fatima", "Abdullahi", "Maryam", "Yusuf", "Hauwa", "Sani"];
  const middleNames = ["Fatima", "Ibrahim", "Maryam", "Abdullahi", "Aisha", "Musa", "Hassan", "Zainab", "Umar", "Khadija"];
  const lastNames = ["Yusuf", "Abdullahi", "Ibrahim", "Musa", "Sani", "Bello", "Mohammed", "Usman", "Garba", "Aliyu"];
  const makeRows = (schoolClass: (index: number) => string): string[][] => Array.from({ length: 50 }, (_, index) => ({
    firstName: firstNames[index % firstNames.length],
    middleName: middleNames[(index * 3 + 2) % middleNames.length],
    lastName: lastNames[(index * 7 + 1) % lastNames.length],
    gender: index % 2 === 0 ? "Female" : "Male",
    className: schoolClass(index),
  })).map((student) => [student.firstName, student.middleName, student.lastName, student.gender, student.className]);
  const headers = ["First name", "Middle name", "Last name", "Gender", "Class"];
  const primary = [headers, ...makeRows((index) => "Primary " + (Math.floor(index / 9) + 1 > 6 ? 6 : Math.floor(index / 9) + 1))];
  const jss1 = [headers, ...makeRows(() => "JSS 1")];
  const files = [
    { name: "[Content_Types].xml", content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>' },
    { name: "_rels/.rels", content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
    { name: "xl/workbook.xml", content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Primary Students" sheetId="1" r:id="rId1"/><sheet name="JSS 1 Students" sheetId="2" r:id="rId2"/></sheets></workbook>' },
    { name: "xl/_rels/workbook.xml.rels", content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
    { name: "xl/styles.xml", content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0E7490"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs></styleSheet>' },
    { name: "xl/worksheets/sheet1.xml", content: worksheetXml(primary) },
    { name: "xl/worksheets/sheet2.xml", content: worksheetXml(jss1) },
  ];
  const blob = makeStoredZip(files);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "edutrack-student-register-template.xlsx";
  anchor.click();
  URL.revokeObjectURL(url);
}

export default function SmartDataImportPage() {
  const [file, setFile] = useState<File | null>(null);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [columnMapping, setColumnMapping] = useState<Record<string, string>>({});

  function downloadSample() {
    const csv = ["firstName,middleName,lastName,className", "Amina,Fatima,Yusuf,Primary 1", "Musa,Ibrahim,Abdullahi,JSS 1", "Zainab,Maryam,Ibrahim,Primary 2"].join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "edutrack-student-import-sample.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function preview() {
    if (!file) {
      setError("Select a CSV, XLSX or DOCX file first.");
      return;
    }
    setLoading(true);
    setError("");
    setRows([]);
    setSummary(null);
    setImportResult(null);
    try {
      const body = new FormData();
      body.append("columnMapping", JSON.stringify(columnMapping));
      body.append("file", file);
      // Let the browser set the multipart boundary. Avoid the shared Axios JSON default.
      const response = await api.post("/data-import/students/preview", body, {
        headers: { "Content-Type": undefined },
      });
      setRows(response.data.data.rows || []);
      setSummary(response.data.data);
      setHeaders(response.data.data.headers || []);
    } catch (err: any) {
      setError(err?.response?.data?.message || "Could not read this file.");
    } finally {
      setLoading(false);
    }
  }

  async function executeImport() {
    const eligible = rows.filter((row) =>
      row.status !== "duplicate" &&
      row.status !== "invalid" &&
      row.firstName.trim().length >= 2 &&
      row.lastName.trim().length >= 2
    );
    if (!eligible.length) {
      setError("There are no eligible rows. Correct missing names or duplicates first.");
      return;
    }
    const approved = window.confirm(
      "Import " + eligible.length + " student records into this school? Existing records will not be overwritten."
    );
    if (!approved) return;

    setImporting(true);
    setError("");
    try {
      const response = await api.post("/data-import/students/execute", { rows: eligible });
      setImportResult(response.data.data);
    } catch (err: any) {
      setError(err?.response?.data?.message || "Student import failed.");
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="space-y-6 p-4 text-slate-900 dark:text-white md:p-6">
      <div>
        <p className="text-sm font-semibold text-cyan-600">EDUTRACK DATA TOOLS</p>
        <h1 className="mt-1 text-2xl font-bold md:text-3xl">Smart Data Import</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-500 dark:text-slate-400">
          Upload a student register in CSV, Excel or Word format. For a simple import, first name, last name and an existing class are required. Middle name is supported but optional. EduTrack generates admission numbers; date of birth is optional.
        </p>
      </div>

      <section className="rounded-2xl border border-cyan-200 bg-cyan-50 p-5 text-slate-900 dark:border-cyan-900 dark:bg-cyan-950/30 dark:text-white">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="font-semibold">Use this simple student format</h2><p className="mt-1 text-sm text-slate-600 dark:text-slate-300">This Excel workbook has two sheets: Primary Students (50 examples across Primary 1–6) and JSS 1 Students (50 examples). It contains only names, gender and class — no admission numbers or dates of birth.</p></div><button type="button" onClick={downloadStudentRegisterWorkbook} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-cyan-700 px-4 py-2.5 text-sm font-semibold text-cyan-800 dark:text-cyan-200"><Download size={16}/> Download Excel workbook</button></div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{[{ first: "Amina", middle: "Fatima", last: "Yusuf", schoolClass: "Primary 1" }, { first: "Musa", middle: "Ibrahim", last: "Abdullahi", schoolClass: "JSS 1" }, { first: "Zainab", middle: "Maryam", last: "Ibrahim", schoolClass: "Primary 2" }].map((student) => <div key={student.first} className="rounded-xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-slate-900"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Student name</p><p className="mt-1 font-semibold">{student.first} {student.middle} {student.last}</p><p className="mt-3 text-xs text-slate-500">Class</p><p className="font-medium">{student.schoolClass}</p></div>)}</div>
        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">IMPORTANT: These 100 names are examples only. Replace them with your real students, and add ALL students in each class — do not stop at 50. Keep each student under the correct class. Create your classes in EduTrack first.</p>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-900">
        <div className="mb-4 flex items-center gap-3">
          <FileSpreadsheet className="text-cyan-600" />
          <h2 className="font-semibold">Upload student register</h2>
        </div>
        <label className="flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed border-slate-300 p-8 text-center hover:border-cyan-500 dark:border-slate-700">
          <Upload className="mb-3 text-cyan-600" size={32} />
          <span className="font-medium">{file?.name || "Choose a CSV, Excel or Word file"}</span>
          <span className="mt-1 text-xs text-slate-500">CSV, Excel (.xlsx) or Word (.docx), up to 10 MB · Legacy .xls and scanned documents are not supported</span>
          <input
            type="file"
            accept=".csv,.xlsx,.docx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="hidden"
            onChange={(event) => {
              setFile(event.target.files?.[0] || null);
              setRows([]);
              setSummary(null);
              setHeaders([]);
              setColumnMapping({});
              setImportResult(null);
              setError("");
            }}
          />
        </label>
        {error && <p className="mt-3 flex items-center gap-2 text-sm text-red-600"><AlertCircle size={16} />{error}</p>}
        <button onClick={preview} disabled={!file || loading} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-cyan-700 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">
          {loading ? <Loader2 className="animate-spin" size={17} /> : <Upload size={17} />}
          {loading ? "Analyzing file..." : "Analyze and preview"}
        </button>
      </section>

      {summary && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {([
              ["Total", summary.total],
              ["Ready", summary.ready],
              ["Incomplete", summary.incomplete],
              ["Invalid", summary.invalid],
              ["Duplicates", summary.duplicates],
            ] as [string, number][]).map(([label, value]) => (
              <div key={label} className="rounded-xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-slate-900">
                <p className="text-xs text-slate-500">{label}</p>
                <p className="mt-1 text-2xl font-bold">{value}</p>
              </div>
            ))}
          </div>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-slate-900">
            <h2 className="font-semibold">Match your spreadsheet columns</h2>
            <p className="mt-1 text-sm text-slate-500">EduTrack guesses common headings. If a field was not recognized correctly, select the column that contains it and analyze again.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {[
                ["firstName", "First name"],
                ["lastName", "Last name"],
                ["middleName", "Middle name"],
                ["admissionNumber", "Admission number"],
                ["className", "Class / arm"],
                ["gender", "Gender"],
                ["dateOfBirth", "Date of birth"],
                ["phone", "Phone"],
                ["email", "Email"],
              ].map(([field, label]) => (
                <label key={field} className="text-sm">
                  <span className="mb-1 block font-medium">{label}</span>
                  <select
                    className="w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-700"
                    value={columnMapping[field] || ""}
                    onChange={(event) => setColumnMapping((current) => ({ ...current, [field]: event.target.value }))}
                  >
                    <option value="">Automatic detection</option>
                    {headers.map((header) => <option key={header} value={header}>{header}</option>)}
                  </select>
                </label>
              ))}
            </div>
            <button onClick={preview} disabled={loading || !file} className="mt-4 rounded-xl border border-cyan-700 px-4 py-2 text-sm font-semibold text-cyan-700 disabled:opacity-50 dark:text-cyan-300">
              {loading ? "Re-analyzing..." : "Apply mapping and re-analyze"}
            </button>
          </section>

          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-slate-900">
            <div className="border-b border-slate-200 p-4 dark:border-white/10">
              <h2 className="font-semibold">Review and correct extracted records</h2>
              <p className="mt-1 text-xs text-slate-500">You can correct names, admission numbers and other extracted values before approval. Missing gender, date of birth or class is allowed.</p>
            </div>
            <div className="grid gap-4 p-4 sm:grid-cols-2 2xl:grid-cols-3">
              {rows.map((row, index) => (
                <article key={row.rowNumber} className="min-w-0 rounded-xl border border-slate-200 p-4 dark:border-white/10">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-500">Spreadsheet row {row.rowNumber}</span>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${row.status === "ready" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" : row.status === "duplicate" || row.status === "invalid" ? "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300" : "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"}`}>{row.status}</span>
                  </div>
                  <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="min-w-0 text-xs font-medium text-slate-600 dark:text-slate-300">Admission number
                      <input aria-label="Admission number" className="mt-1 w-full min-w-0 rounded-lg border border-slate-300 bg-transparent px-2.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:text-white" value={row.admissionNumber} onChange={(e) => setRows((current) => current.map((item, i) => i === index ? { ...item, admissionNumber: e.target.value, admissionNumberGenerated: false } : item))} />
                      {row.admissionNumberGenerated && <span className="mt-1 block text-[11px] text-cyan-600">Generated by EduTrack</span>}
                    </label>
                    <label className="min-w-0 text-xs font-medium text-slate-600 dark:text-slate-300">First name
                      <input aria-label="First name" className="mt-1 w-full min-w-0 rounded-lg border border-slate-300 bg-transparent px-2.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:text-white" value={row.firstName} onChange={(e) => setRows((current) => current.map((item, i) => i === index ? { ...item, firstName: e.target.value } : item))} />
                    </label>
                    <label className="min-w-0 text-xs font-medium text-slate-600 dark:text-slate-300">Middle name (optional)
                      <input aria-label="Middle name" className="mt-1 w-full min-w-0 rounded-lg border border-slate-300 bg-transparent px-2.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:text-white" value={row.middleName || ""} onChange={(e) => setRows((current) => current.map((item, i) => i === index ? { ...item, middleName: e.target.value } : item))} />
                    </label>
                    <label className="min-w-0 text-xs font-medium text-slate-600 dark:text-slate-300">Last name
                      <input aria-label="Last name" className="mt-1 w-full min-w-0 rounded-lg border border-slate-300 bg-transparent px-2.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:text-white" value={row.lastName} onChange={(e) => setRows((current) => current.map((item, i) => i === index ? { ...item, lastName: e.target.value } : item))} />
                    </label>
                    <label className="min-w-0 text-xs font-medium text-slate-600 dark:text-slate-300">Gender
                      <select aria-label="Gender" className="mt-1 w-full min-w-0 rounded-lg border border-slate-300 bg-transparent px-2.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:text-white" value={row.gender || ""} onChange={(e) => setRows((current) => current.map((item, i) => i === index ? { ...item, gender: e.target.value } : item))}>
                        <option value="">Not supplied</option><option value="male">Male</option><option value="female">Female</option>
                      </select>
                    </label>
                    <label className="min-w-0 text-xs font-medium text-slate-600 dark:text-slate-300">Date of birth
                      <input aria-label="Date of birth" type="date" className="mt-1 w-full min-w-0 rounded-lg border border-slate-300 bg-transparent px-2.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:text-white" value={row.dateOfBirth || ""} onChange={(e) => setRows((current) => current.map((item, i) => i === index ? { ...item, dateOfBirth: e.target.value } : item))} />
                    </label>
                    <label className="min-w-0 text-xs font-medium text-slate-600 dark:text-slate-300 sm:col-span-2">Class name
                      <input aria-label="Class name" className="mt-1 w-full min-w-0 rounded-lg border border-slate-300 bg-transparent px-2.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:text-white" value={row.className || ""} onChange={(e) => setRows((current) => current.map((item, i) => i === index ? { ...item, className: e.target.value, classId: null, matchedClassName: "" } : item))} />
                    </label>
                  </div>
                  {row.warnings.length > 0 && <p className="mt-3 rounded-lg bg-amber-50 p-2 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">{row.warnings.join("; ")}</p>}
                </article>
              ))}
            </div>
            <div className="flex flex-col gap-3 border-t border-slate-100 p-4 dark:border-white/10 sm:flex-row sm:items-center sm:justify-between">
              <p className="flex items-center gap-2 text-xs text-slate-500">
                <CheckCircle2 size={15} />
                Eligible rows need first name, last name and a class that matches an existing EduTrack class. Gender and date of birth are optional; admission numbers are generated.
              </p>
              <button
                onClick={executeImport}
                disabled={importing || rows.every((row) => row.status === "duplicate" || row.status === "invalid")}
                className="rounded-xl bg-emerald-700 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
              >
                {importing ? "Importing..." : "Approve and import eligible students"}
              </button>
            </div>
          </section>
        </>
      )}

      {importResult && (
        <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-slate-900 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-white">
          <h2 className="font-semibold">Import completed</h2>
          <p className="mt-2 text-sm">Created: {importResult.created} · Failed: {importResult.failed}</p>
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{importResult.loginAccountsNote}</p>
          {importResult.results?.filter((item) => item.error).length > 0 && (
            <ul className="mt-3 space-y-1 text-xs text-red-700 dark:text-red-300">
              {importResult.results.filter((item) => item.error).map((item, index) => (
                <li key={index}>Row {item.rowNumber ?? "?"}: {item.student || item.admissionNumber || "Record"} — {item.error}</li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
