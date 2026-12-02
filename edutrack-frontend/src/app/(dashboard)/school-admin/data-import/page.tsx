"use client";

import { useState } from "react";
import api from "../../../../lib/axios";
import { AlertCircle, CheckCircle2, FileSpreadsheet, Loader2, Upload } from "lucide-react";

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
      const response = await api.post("/data-import/students/preview", body);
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
          Upload a student register in CSV, Excel or Word format. EduTrack extracts student names and class headings, proposes admission numbers and lets you review records before importing.
        </p>
      </div>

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
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1250px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800">
                  <tr>{["Row", "Admission number", "First name", "Middle name", "Last name", "Gender", "DOB", "Class name", "Review"].map((heading) => <th key={heading} className="px-3 py-3">{heading}</th>)}</tr>
                </thead>
                <tbody>
                  {rows.map((row, index) => (
                    <tr key={row.rowNumber} className="border-t border-slate-100 align-top dark:border-white/5">
                      <td className="px-3 py-3">{row.rowNumber}</td>
                      <td className="px-3 py-3">
                        <input aria-label="Admission number" className="w-40 rounded-lg border border-slate-300 bg-transparent px-2 py-2 dark:border-slate-700" value={row.admissionNumber} onChange={(e) => setRows((current) => current.map((item, i) => i === index ? { ...item, admissionNumber: e.target.value, admissionNumberGenerated: false } : item))} />
                        {row.admissionNumberGenerated && <span className="mt-1 block text-xs text-cyan-600">Generated</span>}
                      </td>
                      <td className="px-3 py-3"><input aria-label="First name" className="w-32 rounded-lg border border-slate-300 bg-transparent px-2 py-2 dark:border-slate-700" value={row.firstName} onChange={(e) => setRows((current) => current.map((item, i) => i === index ? { ...item, firstName: e.target.value } : item))} /></td>
                      <td className="px-3 py-3"><input aria-label="Middle name" className="w-32 rounded-lg border border-slate-300 bg-transparent px-2 py-2 dark:border-slate-700" value={row.middleName || ""} onChange={(e) => setRows((current) => current.map((item, i) => i === index ? { ...item, middleName: e.target.value } : item))} /></td>
                      <td className="px-3 py-3"><input aria-label="Last name" className="w-32 rounded-lg border border-slate-300 bg-transparent px-2 py-2 dark:border-slate-700" value={row.lastName} onChange={(e) => setRows((current) => current.map((item, i) => i === index ? { ...item, lastName: e.target.value } : item))} /></td>
                      <td className="px-3 py-3">
                        <select aria-label="Gender" className="w-28 rounded-lg border border-slate-300 bg-transparent px-2 py-2 dark:border-slate-700" value={row.gender || ""} onChange={(e) => setRows((current) => current.map((item, i) => i === index ? { ...item, gender: e.target.value } : item))}>
                          <option value="">Not supplied</option><option value="male">Male</option><option value="female">Female</option>
                        </select>
                      </td>
                      <td className="px-3 py-3"><input aria-label="Date of birth" type="date" className="w-36 rounded-lg border border-slate-300 bg-transparent px-2 py-2 dark:border-slate-700" value={row.dateOfBirth || ""} onChange={(e) => setRows((current) => current.map((item, i) => i === index ? { ...item, dateOfBirth: e.target.value } : item))} /></td>
                      <td className="px-3 py-3"><input aria-label="Class name" className="w-32 rounded-lg border border-slate-300 bg-transparent px-2 py-2 dark:border-slate-700" value={row.className || ""} onChange={(e) => setRows((current) => current.map((item, i) => i === index ? { ...item, className: e.target.value, classId: null, matchedClassName: "" } : item))} /></td>
                      <td className="px-3 py-3">
                        <span className={row.status === "ready" ? "text-emerald-600" : row.status === "duplicate" || row.status === "invalid" ? "text-red-600" : "text-amber-600"}>{row.status}</span>
                        {row.warnings.length > 0 && <p className="mt-1 max-w-xs text-xs text-slate-500">{row.warnings.join("; ")}</p>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-col gap-3 border-t border-slate-100 p-4 dark:border-white/10 sm:flex-row sm:items-center sm:justify-between">
              <p className="flex items-center gap-2 text-xs text-slate-500">
                <CheckCircle2 size={15} />
                Eligible rows are imported as new students. Class, gender and date of birth may be blank.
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
