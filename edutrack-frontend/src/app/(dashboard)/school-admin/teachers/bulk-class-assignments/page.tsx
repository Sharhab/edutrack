"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import Link from "next/link";
import { ArrowLeft, Loader2, RefreshCw, Upload } from "lucide-react";

import api from "../../../../../../lib/axios";
import { getClasses } from "../../../../../../lib/classes";
import { getTeachers, updateTeacher } from "../../../../../../lib/teachers";
import type { ClassItem } from "../../../../../../types/class";
import type { Teacher } from "../../../../../../types/teacher";

type ImportRow = { teacherName: string; classNames: string[]; line: number };
type ResultRow = ImportRow & { status: "updated" | "unchanged" | "failed"; message: string };

function normalize(value: string) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
}
function teacherName(teacher: Teacher) {
  return [teacher.userId?.firstName || teacher.firstName || "", teacher.middleName || "", teacher.userId?.lastName || teacher.lastName || ""].filter(Boolean).join(" ").trim();
}
function errorText(error: unknown) {
  if (axios.isAxiosError(error)) return error.response?.data?.message || "Request failed";
  return error instanceof Error ? error.message : "Request failed";
}
function ids(value: Teacher["classIds"]) {
  return (value || []).map((item) => typeof item === "string" ? item : item._id);
}

export default function BulkTeacherClassAssignmentsPage() {
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [paste, setPaste] = useState("");
  const [mode, setMode] = useState<"add" | "replace">("add");
  const [results, setResults] = useState<ResultRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const [teacherRows, classRows] = await Promise.all([getTeachers({ search: "" }), getClasses()]);
      setTeachers(teacherRows || []);
      setClasses((classRows || []).filter((item) => item.isActive !== false));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const activeTeachers = useMemo(() => teachers.filter((item) => item.status === "active" && item.userId?.isActive === true), [teachers]);

  function parseRows(): ImportRow[] {
    const lines = paste.split(/\r?\n/).filter((line) => line.trim());
    if (!lines.length) throw new Error("Paste teacher and class assignment rows first.");
    const first = lines[0].toLowerCase();
    const hasHeader = (first.includes("name") || first.includes("teacher")) && first.includes("class");
    const data = hasHeader ? lines.slice(1) : lines;
    return data.map((line, index) => {
      const columns = line.split("\t").map((part) => part.trim());
      const name = columns[0] || "";
      const classesText = columns.slice(1).join(" ").trim();
      const classNames = classesText.split(/[;,|]/).map((part) => part.trim()).filter(Boolean);
      if (!name || !classNames.length) throw new Error(`Row ${hasHeader ? index + 2 : index + 1}: provide a teacher name and at least one class.`);
      return { teacherName: name, classNames, line: hasHeader ? index + 2 : index + 1 };
    });
  }

  async function handleImport() {
    setError("");
    setNotice("");
    setResults([]);
    let rows: ImportRow[];
    try { rows = parseRows(); } catch (err) { setError(errorText(err)); return; }

    const prepared = rows.map((row) => {
      const matches = activeTeachers.filter((teacher) => normalize(teacherName(teacher)) === normalize(row.teacherName));
      if (matches.length !== 1) return { row, error: matches.length ? "Teacher name is ambiguous; use a unique full name." : "No matching active teacher found." };
      const classMatches = row.classNames.map((name) => {
        const found = classes.filter((item) => normalize(item.name) === normalize(name));
        return { name, found };
      });
      const missing = classMatches.find((item) => item.found.length !== 1);
      if (missing) return { row, error: missing.found.length ? `Class "${missing.name}" is ambiguous.` : `Class "${missing.name}" does not exist or is inactive.` };
      const matchedIds = classMatches.map((item) => item.found[0]._id);
      if (new Set(matchedIds).size !== matchedIds.length) return { row, error: "Duplicate class names were supplied for this teacher." };
      return { row, teacher: matches[0], matchedIds };
    });

    const validRows = prepared.filter((item): item is typeof item & { teacher: Teacher; matchedIds: string[] } => "teacher" in item && Boolean(item.teacher) && "matchedIds" in item);
    const duplicateTeacherIds = new Set<string>();
    const seen = new Set<string>();
    for (const item of validRows) {
      if (seen.has(item.teacher._id)) duplicateTeacherIds.add(item.teacher._id);
      seen.add(item.teacher._id);
    }
    const hasReplacement = mode === "replace" && validRows.some((item) => ids(item.teacher.classIds).some((id) => !item.matchedIds.includes(id)));
    if (hasReplacement && !window.confirm("Replace mode will remove existing class assignments not listed in this import. Continue?")) return;
    if (duplicateTeacherIds.size && !window.confirm("Some teachers appear more than once. Their rows will be processed in order, and later rows may change the earlier result. Continue?")) return;

    setSaving(true);
    const output: ResultRow[] = [];
    for (const item of prepared) {
      if (!("teacher" in item) || !item.teacher || !("matchedIds" in item)) {
        output.push({ ...item.row, status: "failed", message: item.error || "Could not match teacher or class." });
        continue;
      }
      const currentIds = ids(item.teacher.classIds);
      const nextIds = mode === "add" ? [...new Set([...currentIds, ...item.matchedIds])] : item.matchedIds;
      if (currentIds.length === nextIds.length && currentIds.every((id) => nextIds.includes(id))) {
        output.push({ ...item.row, status: "unchanged", message: "Teacher already has these class assignments." });
        continue;
      }
      try {
        await updateTeacher(item.teacher._id, { classIds: nextIds } as any);
        output.push({ ...item.row, status: "updated", message: mode === "add" ? "Classes added; existing assignments retained." : "Class assignments replaced." });
      } catch (err) {
        output.push({ ...item.row, status: "failed", message: errorText(err) });
      }
    }
    setResults(output);
    await load();
    const updated = output.filter((item) => item.status === "updated").length;
    const unchanged = output.filter((item) => item.status === "unchanged").length;
    const failed = output.filter((item) => item.status === "failed").length;
    setNotice(`Import finished: ${updated} updated, ${unchanged} unchanged, ${failed} failed.`);
    setSaving(false);
  }

  if (loading) return <div className="p-6 text-sm text-slate-500">Loading teachers and classes...</div>;

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/school-admin/teachers/bulk" className="mb-3 inline-flex items-center gap-2 text-sm text-blue-700 hover:underline"><ArrowLeft size={16} /> Back to Teacher Bulk Entry</Link>
          <h1 className="text-2xl font-bold text-slate-900">Bulk Teacher Class Assignments</h1>
          <p className="mt-1 text-sm text-slate-600">Assign multiple classes to existing teachers from a pasted school register.</p>
        </div>
      </div>
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="rounded-lg border border-sky-100 bg-sky-50 p-3 text-sm text-sky-900">
          <strong>Accepted columns (tab-separated):</strong>
          <p className="mt-1 font-mono text-xs">Teacher Name[TAB]Class 1, Class 2</p>
          <p className="mt-2 text-xs">Separate multiple classes with commas, semicolons or |. Names are matched to active teachers and active classes already in this school.</p>
        </div>
        <label className="block text-sm font-medium text-slate-700">Assignment mode
          <select value={mode} onChange={(event) => setMode(event.target.value as "add" | "replace")} className="mt-2 w-full rounded-lg border border-slate-300 bg-white p-3">
            <option value="add">Add classes — keep existing assignments (recommended)</option>
            <option value="replace">Replace classes — remove classes not listed</option>
          </select>
        </label>
        {mode === "replace" && <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">Replace mode removes all current class assignments for each imported teacher except the classes listed in that row.</p>}
        <textarea value={paste} onChange={(event) => { setPaste(event.target.value); setResults([]); setNotice(""); }} rows={10} placeholder={"Teacher Name\tClass 1, Class 2\nAisha Bello\tPrimary 1, Primary 2"} className="w-full rounded-lg border border-slate-300 p-3 font-mono text-sm text-slate-900" />
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={() => void handleImport()} disabled={saving || !paste.trim()} className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-3 font-semibold text-white disabled:opacity-50">
            {saving ? <Loader2 className="animate-spin" size={17} /> : <Upload size={17} />}
            {saving ? "Updating assignments..." : "Import Class Assignments"}
          </button>
          <button type="button" onClick={() => { setPaste(""); setResults([]); setNotice(""); setError(""); }} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-3 text-slate-700"><RefreshCw size={16} /> Clear</button>
        </div>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}
      </section>
      {results.length > 0 && <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 p-4 font-semibold text-slate-900">Import Results</div>
        <div className="divide-y divide-slate-100">{results.map((item, index) => <div key={`${item.line}-${index}`} className="grid gap-1 p-4 text-sm sm:grid-cols-[1fr_1fr_auto] sm:items-center">
          <span className="font-medium text-slate-900">{item.teacherName}</span>
          <span className="text-slate-600">{item.classNames.join(", ")} — {item.message}</span>
          <span className={item.status === "failed" ? "font-semibold text-red-600" : item.status === "updated" ? "font-semibold text-emerald-700" : "font-semibold text-slate-500"}>{item.status.toUpperCase()}</span>
        </div>)}</div>
      </section>}
    </div>
  );
}
