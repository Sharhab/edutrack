"use client";

import { useRef, useState } from "react";
import axios from "axios";
import { AlertCircle, CheckCircle2, FileUp, Loader2 } from "lucide-react";
import { bulkAssignStudentClasses, type StudentClassAssignment } from "../../lib/students";

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let value = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"' && quoted && line[i + 1] === '"') {
      value += '"';
      i += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === "," && !quoted) {
      cells.push(value.trim());
      value = "";
    } else {
      value += char;
    }
  }
  cells.push(value.trim());
  return cells;
}

function parseAssignments(csv: string): StudentClassAssignment[] {
  const lines = csv.replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim());
  if (lines.length < 2) throw new Error("The CSV must contain a header and at least one student row.");

  const headers = parseCsvLine(lines[0]).map((value) => value.toLowerCase().replace(/[^a-z]/g, ""));
  const admissionIndex = headers.findIndex((value) => ["admissionnumber", "admissionno", "admission"].includes(value));
  const classIndex = headers.findIndex((value) => ["class", "classname", "targetclass"].includes(value));
  if (admissionIndex < 0 || classIndex < 0) {
    throw new Error('Required columns not found. Use the exported assignment file with "Admission Number" and "Class" columns.');
  }

  return lines.slice(1).map((line, index) => {
    const cells = parseCsvLine(line);
    const admissionNumber = cells[admissionIndex] || "";
    const className = cells[classIndex] || "";
    if (!admissionNumber || !className) {
      throw new Error(`Row ${index + 2} is missing an admission number or class.`);
    }
    return { admissionNumber, className };
  });
}

export default function StudentClassAssignmentTool({ onComplete }: { onComplete: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [assignments, setAssignments] = useState<StudentClassAssignment[]>([]);
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleFile(file?: File) {
    if (!file) return;
    setError("");
    setMessage("");
    try {
      const parsed = parseAssignments(await file.text());
      if (parsed.length > 500) throw new Error("Upload no more than 500 assignments at a time.");
      setAssignments(parsed);
      setFileName(file.name);
    } catch (err) {
      setAssignments([]);
      setFileName("");
      setError(err instanceof Error ? err.message : "Unable to read this CSV file.");
    }
  }

  async function handleAssign() {
    if (!assignments.length) return;
    const confirmed = window.confirm(
      `Apply ${assignments.length} class assignments from "${fileName}"? Students without a class will be assigned, and students already in a class will be moved to the class shown in the file. This will replace their current class assignments.`
    );
    if (!confirmed) return;

    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await bulkAssignStudentClasses(assignments);
      setMessage(`Completed: ${result.assigned || 0} newly assigned, ${result.moved || 0} moved to another class, ${result.unchanged || 0} already in the requested class.`);
      setAssignments([]);
      setFileName("");
      if (inputRef.current) inputRef.current.value = "";
      onComplete();
    } catch (err) {
      const text = axios.isAxiosError(err)
        ? err.response?.data?.message
        : undefined;
      setError(text || "Class assignment failed. No records were intentionally overwritten.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-6 rounded-2xl border border-cyan-400/20 bg-cyan-500/[0.04] p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <div className="rounded-xl bg-cyan-500/10 p-2 text-cyan-300"><FileUp size={19} /></div>
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold text-white">Assign or move students between classes</h3>
          <p className="mt-1 text-sm text-slate-400">
            Upload a class-assignment CSV. EduTrack matches existing students by admission number, assigns students without a class, and can move students who already belong to another class.
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          ref={inputRef}
          type="file"
          accept=".csv,text/csv"
          disabled={busy}
          onChange={(event) => void handleFile(event.target.files?.[0])}
          className="block w-full text-sm text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white"
        />
        <button
          type="button"
          onClick={() => void handleAssign()}
          disabled={busy || assignments.length === 0}
          className="btn-primary inline-flex shrink-0 items-center justify-center disabled:opacity-50"
        >
          {busy ? <Loader2 size={16} className="mr-2 animate-spin" /> : <CheckCircle2 size={16} className="mr-2" />}
          {busy ? "Assigning..." : `Apply ${assignments.length || ""} Assignments`}
        </button>
      </div>

      {fileName && assignments.length > 0 && (
        <p className="mt-3 text-sm text-cyan-200">{fileName}: {assignments.length} rows ready for validation.</p>
      )}
      {error && <p role="alert" className="mt-3 flex items-start gap-2 text-sm text-red-300"><AlertCircle size={16} className="mt-0.5 shrink-0" />{error}</p>}
      {message && <p role="status" className="mt-3 flex items-start gap-2 text-sm text-emerald-300"><CheckCircle2 size={16} className="mt-0.5 shrink-0" />{message}</p>}

      <p className="mt-3 text-xs text-slate-500">
        Safety checks: school-scoped admission numbers, valid classes, no duplicate rows, and full-batch validation before changes are applied. Existing class assignments are changed only to the class named in the uploaded file.
      </p>
    </div>
  );
}
