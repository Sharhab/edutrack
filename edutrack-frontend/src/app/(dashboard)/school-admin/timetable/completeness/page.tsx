"use client";

import { useEffect, useMemo, useState } from "react";
import { RefreshCw, AlertTriangle, CheckCircle2 } from "lucide-react";
import api from "../../../../../lib/axios";

type Ref = string | { _id?: string; name?: string; firstName?: string; lastName?: string } | null;
type ClassItem = { _id: string; name: string; isActive?: boolean };
type Requirement = { _id: string; classId: Ref; subjectId: Ref; teacherId: Ref; periodsPerWeek: number; isActive?: boolean };
type Entry = { _id: string; classId: Ref; subjectId: Ref; teacherId: Ref; day: string; periodId: Ref; isActive?: boolean };
function list<T>(r: any, keys: string[] = []): T[] { const d = r?.data?.data ?? r?.data ?? []; if (Array.isArray(d)) return d; for (const k of keys) if (Array.isArray(d?.[k])) return d[k]; return []; }
function id(v: Ref): string { return typeof v === "string" ? v : v?._id || ""; }
function label(v: Ref): string { if (!v) return "Not assigned"; if (typeof v === "string") return v; return v.name || [v.firstName, v.lastName].filter(Boolean).join(" ") || v._id || "Unknown"; }

export default function TimetableCompletenessPage() {
  const [sessions, setSessions] = useState<any[]>([]);
  const [terms, setTerms] = useState<any[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [sessionId, setSessionId] = useState("");
  const [termId, setTermId] = useState("");
  const [requirements, setRequirements] = useState<Requirement[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { (async () => { try { const [s, c] = await Promise.all([api.get("/sessions"), api.get("/classes")]); const ss = list<any>(s, ["sessions"]); setSessions(ss); setClasses(list<ClassItem>(c, ["classes"])); const current = ss.find(x => x.isCurrent) || ss[0]; if (current) setSessionId(current._id); } catch (e:any) { setError(e?.response?.data?.message || "Could not load sessions and classes."); } })(); }, []);
  useEffect(() => { if (!sessionId) { setTerms([]); setTermId(""); return; } (async () => { try { const r = await api.get("/terms", { params: { sessionId } }); const ts = list<any>(r, ["terms"]); setTerms(ts); const current = ts.find(x => x.isCurrent) || ts[0]; setTermId(current?._id || ""); } catch (e:any) { setError(e?.response?.data?.message || "Could not load terms."); } })(); }, [sessionId]);
  async function refresh() { if (!sessionId || !termId) return; setLoading(true); setError(""); try { const [r, t] = await Promise.all([api.get("/timetable-requirements", { params: { sessionId, termId } }), api.get("/timetables", { params: { sessionId, termId, isActive: true } })]); setRequirements(list<Requirement>(r, ["requirements"]).filter(x => x.isActive !== false)); setEntries(list<Entry>(t, ["entries", "timetables"]).filter(x => x.isActive !== false)); } catch (e:any) { setError(e?.response?.data?.message || "Could not load timetable data."); } finally { setLoading(false); } }
  useEffect(() => { refresh(); }, [sessionId, termId]);

  const report = useMemo(() => {
    const requiredByKey = new Map<string, number>();
    const scheduledByKey = new Map<string, number>();
    const unassigned = requirements.filter(r => !id(r.teacherId));
    for (const r of requirements) requiredByKey.set([id(r.classId), id(r.subjectId), id(r.teacherId)].join("|"), (requiredByKey.get([id(r.classId), id(r.subjectId), id(r.teacherId)].join("|")) || 0) + Number(r.periodsPerWeek || 0));
    for (const e of entries) { const key = [id(e.classId), id(e.subjectId), id(e.teacherId)].join("|"); scheduledByKey.set(key, (scheduledByKey.get(key) || 0) + 1); }
    const gaps = [...requiredByKey.entries()].map(([key, required]) => { const scheduled = scheduledByKey.get(key) || 0; const [classId, subjectId, teacherId] = key.split("|"); return { key, className: classes.find(c => c._id === classId)?.name || classId || "Unknown class", subjectId, teacherId, required, scheduled, missing: Math.max(0, required - scheduled), excess: Math.max(0, scheduled - required) }; }).filter(x => x.missing || x.excess);
    const classIds = new Set(entries.map(e => id(e.classId)));
    const missingClasses = classes.filter(c => c.isActive !== false && !classIds.has(c._id));
    const classSlots = new Map<string, Entry[]>(); const teacherSlots = new Map<string, Entry[]>();
    for (const e of entries) { const slot = e.day + "|" + id(e.periodId); const ck = id(e.classId) + "|" + slot; const tk = id(e.teacherId) + "|" + slot; classSlots.set(ck, [...(classSlots.get(ck) || []), e]); if (id(e.teacherId)) teacherSlots.set(tk, [...(teacherSlots.get(tk) || []), e]); }
    const clashes = [...[...classSlots.entries()].filter(([,v]) => v.length > 1).map(([k,v]) => ({ kind: "Class double-booked", slot: k, count: v.length })), ...[...teacherSlots.entries()].filter(([,v]) => v.length > 1).map(([k,v]) => ({ kind: "Teacher double-booked", slot: k, count: v.length }))];
    const required = requirements.reduce((n,r) => n + Number(r.periodsPerWeek || 0), 0);
    const scheduled = entries.length;
    return { required, scheduled, missing: gaps.reduce((n,g) => n + g.missing, 0), gaps, missingClasses, unassigned, clashes };
  }, [requirements, entries, classes]);

  const ready = requirements.length > 0 && report.missing === 0 && report.gaps.length === 0 && report.missingClasses.length === 0 && report.unassigned.length === 0 && report.clashes.length === 0;
  return <div className="space-y-6 text-white">
    <header><h1 className="text-2xl font-bold">Timetable Completeness Report</h1><p className="mt-1 text-sm text-white/60">Check whether every active teaching requirement is represented in the timetable and identify obvious gaps or clashes.</p></header>
    <div className="grid gap-4 rounded-2xl border border-white/10 bg-white/5 p-5 md:grid-cols-2">
      <label className="text-sm text-white/70">Session<select className="input mt-2 w-full" value={sessionId} onChange={e=>setSessionId(e.target.value)}><option value="">Select session</option>{sessions.map(s=><option key={s._id} value={s._id}>{s.name}</option>)}</select></label>
      <label className="text-sm text-white/70">Term<select className="input mt-2 w-full" value={termId} onChange={e=>setTermId(e.target.value)} disabled={!sessionId}><option value="">Select term</option>{terms.map(t=><option key={t._id} value={t._id}>{t.name}</option>)}</select></label>
      <div className="md:col-span-2 flex justify-end"><button className="btn-secondary inline-flex items-center gap-2" onClick={refresh} disabled={loading}><RefreshCw size={16} className={loading ? "animate-spin" : ""}/> Refresh report</button></div>
    </div>
    {error && <p className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
    {loading ? <p className="text-sm text-white/60">Checking timetable...</p> : sessionId && termId && <>
      <div className={`rounded-2xl border p-4 ${ready ? "border-emerald-500/30 bg-emerald-500/10" : "border-amber-500/30 bg-amber-500/10"}`}><div className="flex items-center gap-2 font-semibold">{ready ? <CheckCircle2 size={20}/> : <AlertTriangle size={20}/>} {ready ? "No completeness issues detected" : "Review required"}</div><p className="mt-1 text-sm text-white/70">{requirements.length} active requirements · {report.required} required periods · {report.scheduled} scheduled entries</p></div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[{label:"Unscheduled periods",value:report.missing},{label:"Classes without entries",value:report.missingClasses.length},{label:"Requirements without teacher",value:report.unassigned.length},{label:"Detected clashes",value:report.clashes.length}].map(x=><div key={x.label} className="rounded-xl border border-white/10 bg-white/5 p-4"><p className="text-sm text-white/50">{x.label}</p><p className="mt-2 text-2xl font-bold">{x.value}</p></div>)}</div>
      <section className="rounded-2xl border border-white/10 bg-white/5 p-5"><h2 className="font-semibold">Subject scheduling gaps</h2>{report.gaps.length ? <div className="mt-3 space-y-2">{report.gaps.map(g=><div key={g.key} className="rounded-lg border border-white/10 p-3 text-sm"><strong>{g.className}</strong><p className="mt-1 text-white/60">Subject ID: {g.subjectId || "Unknown"} · Teacher ID: {g.teacherId || "Unassigned"}</p><p className="mt-1 text-amber-300">Required {g.required}, scheduled {g.scheduled}, missing {g.missing}{g.excess ? `, excess ${g.excess}` : ""}</p></div>)}</div> : <p className="mt-2 text-sm text-white/50">All configured requirement totals are represented.</p>}</section>
      <section className="rounded-2xl border border-white/10 bg-white/5 p-5"><h2 className="font-semibold">Classes without timetable entries</h2>{report.missingClasses.length ? <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-amber-300">{report.missingClasses.map(c=><li key={c._id}>{c.name}</li>)}</ul> : <p className="mt-2 text-sm text-white/50">Every active class has at least one entry.</p>}</section>
      <section className="rounded-2xl border border-white/10 bg-white/5 p-5"><h2 className="font-semibold">Requirements without assigned teachers</h2>{report.unassigned.length ? <p className="mt-2 text-sm text-amber-300">{report.unassigned.length} active requirement(s) have no teacher assigned.</p> : <p className="mt-2 text-sm text-white/50">All active requirements have a teacher.</p>}</section>
      <section className="rounded-2xl border border-white/10 bg-white/5 p-5"><h2 className="font-semibold">Detected clashes</h2>{report.clashes.length ? <ul className="mt-3 space-y-2 text-sm text-amber-300">{report.clashes.map((c,i)=><li key={i}>{c.kind}: {c.count} entries at {c.slot}</li>)}</ul> : <p className="mt-2 text-sm text-white/50">No duplicate class or teacher period slots detected.</p>}</section>
    </>}
  </div>;
}
