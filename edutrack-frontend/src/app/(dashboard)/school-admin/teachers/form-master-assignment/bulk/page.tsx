"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { ClipboardPaste, Loader2, RefreshCw, Upload } from "lucide-react";

import api from "../../../../../../lib/axios";
import {
  assignFormMaster,
  getFormMasterAssignments,
  reassignFormMaster,
} from "../../../../../../lib/form-master-assignments";
import type {
  FormMasterAssignment,
  FormMasterSession,
} from "../../../../../../lib/form-master-assignments";
import { getClasses } from "../../../../../../lib/classes";
import { getTeachers } from "../../../../../../lib/teachers";
import type { ClassItem } from "../../../../../../types/class";
import type { Teacher } from "../../../../../../types/teacher";

type ImportRow = { teacherName: string; className: string; line: number };
type ResultRow = ImportRow & { status: "assigned" | "unchanged" | "failed"; message: string };

function normalize(value: string) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
}
function getTeacherName(teacher: Teacher) {
  return [teacher.userId?.firstName || teacher.firstName || "", teacher.middleName || "", teacher.userId?.lastName || teacher.lastName || ""].filter(Boolean).join(" ").trim();
}
function getAssignmentTeacherName(value: FormMasterAssignment["teacherId"]) {
  if (typeof value === "string") return value;
  return value.userId ? [value.userId.firstName, value.userId.lastName].filter(Boolean).join(" ") : "";
}
function getId(value: FormMasterAssignment["classId"]) {
  return typeof value === "string" ? value : value._id;
}
function errorText(error: unknown) {
  if (axios.isAxiosError(error)) return error.response?.data?.message || "Request failed";
  return error instanceof Error ? error.message : "Request failed";
}

export default function BulkFormMasterImportPage() {
  const [sessions, setSessions] = useState<FormMasterSession[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [sessionId, setSessionId] = useState("");
  const [paste, setPaste] = useState("");
  const [assignments, setAssignments] = useState<FormMasterAssignment[]>([]);
  const [results, setResults] = useState<ResultRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadAssignments = useCallback(async (id: string) => {
    setAssignments(await getFormMasterAssignments(id));
  }, []);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const [sessionResponse, classRows, teacherRows] = await Promise.all([
        api.get("/sessions"), getClasses(), getTeachers({ search: "" }),
      ]);
      const sessionRows: FormMasterSession[] = sessionResponse.data?.data || [];
      setSessions(sessionRows);
      setClasses(classRows || []);
      setTeachers(teacherRows || []);
      const current = sessionRows.find((item) => item.isCurrent) || sessionRows[0];
      if (current) {
        setSessionId(current._id);
        await loadAssignments(current._id);
      }
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
    }
  }, [loadAssignments]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (sessionId) void loadAssignments(sessionId).catch((err) => setError(errorText(err)));
  }, [sessionId, loadAssignments]);

  const activeTeachers = useMemo(() => teachers.filter((item) => item.status === "active" && item.userId?.isActive === true), [teachers]);
  const activeClasses = useMemo(() => classes.filter((item) => item.isActive !== false), [classes]);

  function parseRows(): ImportRow[] {
    const lines = paste.split(/\r?\n/).filter((line) => line.trim());
    if (!lines.length) throw new Error("Paste teacher name and class rows first.");
    const first = lines[0].toLowerCase();
    const hasHeader = (first.includes("name") || first.includes("teacher")) && first.includes("class");
    const data = hasHeader ? lines.slice(1) : lines;
    return data.map((line, index) => {
      const columns = line.split("\t").map((part) => part.trim());
      if (columns.length < 2 || !columns[0] || !columns[1]) {
        throw new Error(`Row ${hasHeader ? index + 2 : index + 1}: provide Teacher Name and Form Master Class in two columns.`);
      }
      return { teacherName: columns[0], className: columns[1], line: hasHeader ? index + 2 : index + 1 };
    });
  }

  async function handleImport() {
    setError("");
    setNotice("");
    setResults([]);
    if (!sessionId) { setError("Select an academic session."); return; }
    let rows: ImportRow[];
    try { rows = parseRows(); } catch (err) { setError(errorText(err)); return; }

    const prepared = rows.map((row) => {
      const matchingTeachers = activeTeachers.filter((teacher) => normalize(getTeacherName(teacher)) === normalize(row.teacherName));
      const matchingClasses = activeClasses.filter((item) => normalize(item.name) === normalize(row.className));
      if (matchingTeachers.length !== 1) return { row, error: matchingTeachers.length ? "Teacher name is ambiguous; use the full unique name." : "No matching active teacher found." };
      if (matchingClasses.length !== 1) return { row, error: matchingClasses.length ? "Class name is ambiguous." : "No matching active class found." };
      return { row, teacher: matchingTeachers[0], schoolClass: matchingClasses[0] };
    });

    const conflicts = prepared.filter((item) => {
      if (!("teacher" in item) || !item.teacher || !("schoolClass" in item) || !item.schoolClass) return false;
      const existing = assignments.find((assignment) => getId(assignment.classId) === item.schoolClass!._id);
      return Boolean(existing && (typeof existing.teacherId === "string" ? existing.teacherId : existing.teacherId._id) !== item.teacher._id);
    });
    if (conflicts.length && !window.confirm(`${conflicts.length} class(es) already have a different Form Master. Continue and reassign those classes to the teachers in this import?`)) return;

    setSaving(true);
    const output: ResultRow[] = [];
    const seenClasses = new Set<string>();
    for (const item of prepared) {
      if (!("teacher" in item) || !item.teacher || !("schoolClass" in item) || !item.schoolClass) {
        output.push({ ...item.row, status: "failed", message: item.error || "Could not match teacher or class." });
        continue;
      }
      const { teacher, schoolClass, row } = item;
      if (seenClasses.has(schoolClass._id)) {
        output.push({ ...row, status: "failed", message: "This class appears more than once in the pasted list." });
        continue;
      }
      seenClasses.add(schoolClass._id);
      const existing = assignments.find((assignment) => getId(assignment.classId) === schoolClass._id);
      const existingTeacherId = existing ? (typeof existing.teacherId === "string" ? existing.teacherId : existing.teacherId._id) : "";
      try {
        if (existing && existingTeacherId === teacher._id) {
          output.push({ ...row, status: "unchanged", message: "Already assigned to this teacher." });
        } else if (existing) {
          await reassignFormMaster(existing._id, teacher._id);
          output.push({ ...row, status: "assigned", message: "Existing assignment reassigned." });
        } else {
          await assignFormMaster({ sessionId, classId: schoolClass._id, teacherId: teacher._id });
          output.push({ ...row, status: "assigned", message: "Form Master assigned." });
        }
      } catch (err) {
        output.push({ ...row, status: "failed", message: errorText(err) });
      }
    }
    setResults(output);
    await loadAssignments(sessionId);
    const assigned = output.filter((item) => item.status === "assigned").length;
    const unchanged = output.filter((item) => item.status === "unchanged").length;
    const failed = output.filter((item) => item.status === "failed").length;
    setNotice(`Import finished: ${assigned} assigned/reassigned, ${unchanged} unchanged, ${failed} failed.`);
    setSaving(false);
  }

  if (loading) return <div className="p-6 text-sm text-slate-500">Loading teacher and class records...</div>;

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">Bulk Form Master Import</h1>
        <p className="mt-1 text-sm text-slate-600">Paste the two columns from your school’s teacher assignment register. Teacher accounts must already exist in EduTrack.</p>
      </header>
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <label className="block text-sm font-medium text-slate-700">Academic Session
          <select value={sessionId} onChange={(event) => { setSessionId(event.target.value); setResults([]); setNotice(""); }} className="mt-2 w-full rounded-lg border border-slate-300 bg-white p-3">
            <option value="">Select session</option>
            {sessions.map((session) => <option key={session._id} value={session._id}>{session.name}{session.isCurrent ? " (Current)" : ""}</option>)}
          </select>
        </label>
        <div className="rounded-lg border border-sky-100 bg-sky-50 p-3 text-sm text-sky-900">
          <strong>Accepted columns (tab-separated):</strong>
          <p className="mt-1 font-mono text-xs">Teacher Name[TAB]Form Master Class</p>
          <p className="mt-2 text-xs">Names and class names are matched against existing active EduTrack records. No gender, email, or personal details are requested here.</p>
        </div>
        <textarea value={paste} onChange={(event) => { setPaste(event.target.value); setResults([]); setNotice(""); }} rows={10} placeholder={"NAME\tFORM MASTER\nGADDAFI YUSUF\tJSS 1"} className="w-full rounded-lg border border-slate-300 p-3 font-mono text-sm text-slate-900" />
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={() => void handleImport()} disabled={saving || !sessionId} className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-3 font-semibold text-white disabled:opacity-50">
            {saving ? <Loader2 className="animate-spin" size={17} /> : <Upload size={17} />}
            {saving ? "Importing assignments..." : "Import Form Masters"}
          </button>
          <button type="button" onClick={() => { setPaste(""); setResults([]); setNotice(""); setError(""); }} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-3 text-slate-700">
            <RefreshCw size={16} /> Clear
          </button>
        </div>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}
      </section>
      {results.length > 0 && <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 p-4 font-semibold text-slate-900">Import Results</div>
        <div className="divide-y divide-slate-100">
          {results.map((item, index) => <div key={`${item.line}-${index}`} className="grid gap-1 p-4 text-sm sm:grid-cols-[1fr_1fr_auto] sm:items-center">
            <span className="font-medium text-slate-900">{item.teacherName}</span>
            <span className="text-slate-600">{item.className} — {item.message}</span>
            <span className={item.status === "failed" ? "font-semibold text-red-600" : item.status === "assigned" ? "font-semibold text-emerald-700" : "font-semibold text-slate-500"}>{item.status.toUpperCase()}</span>
          </div>)}
        </div>
      </section>}
    </div>
  );
}
