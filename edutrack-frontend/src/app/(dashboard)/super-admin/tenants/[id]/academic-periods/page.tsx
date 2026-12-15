"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import axios from "axios";
import api from "../../../../../../lib/axios";
import SectionCard from "../../../../../../components/ui/SectionCard";
import PageLoader from "../../../../../../components/ui/PageLoader";

type AcademicSession = {
  _id: string;
  name: string;
  startDate?: string | null;
  endDate?: string | null;
  isCurrent?: boolean;
};

type AcademicTerm = {
  _id: string;
  name: string;
  sessionId?: string | { _id: string; name?: string };
  startDate?: string | null;
  endDate?: string | null;
  isCurrent?: boolean;
  order?: number;
};

function dateValue(value?: string | null) {
  return value ? new Date(value).toISOString().slice(0, 10) : "";
}

export default function TenantAcademicPeriodsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const schoolId = params.id;
  const [sessions, setSessions] = useState<AcademicSession[]>([]);
  const [terms, setTerms] = useState<AcademicTerm[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState("");
  const [selectedTermId, setSelectedTermId] = useState("");
  const [sessionName, setSessionName] = useState("");
  const [sessionStart, setSessionStart] = useState("");
  const [sessionEnd, setSessionEnd] = useState("");
  const [termName, setTermName] = useState("First Term");
  const [termStart, setTermStart] = useState("");
  const [termEnd, setTermEnd] = useState("");
  const [editStart, setEditStart] = useState("");
  const [editEnd, setEditEnd] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadSessions = useCallback(async () => {
    const response = await api.get(`/super-admin/tenants/${schoolId}/academic/sessions`);
    const rows: AcademicSession[] = response.data?.data || [];
    setSessions(rows);
    const current = rows.find((item) => item.isCurrent) || rows[0];
    if (current) setSelectedSessionId((previous) => previous || current._id);
  }, [schoolId]);

  const loadTerms = useCallback(async (sessionId: string) => {
    if (!sessionId) {
      setTerms([]);
      return;
    }
    const response = await api.get(`/super-admin/tenants/${schoolId}/academic/terms`, { params: { sessionId } });
    setTerms(response.data?.data || []);
  }, [schoolId]);

  useEffect(() => {
    async function load() {
      try {
        setLoading(true);
        setError("");
        await loadSessions();
      } catch (err: unknown) {
        setError(axios.isAxiosError(err) ? err.response?.data?.message || "Could not load academic sessions." : "Could not load academic sessions.");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [loadSessions]);

  useEffect(() => {
    if (!selectedSessionId) return;
    loadTerms(selectedSessionId).catch((err: unknown) => {
      setError(axios.isAxiosError(err) ? err.response?.data?.message || "Could not load terms." : "Could not load terms.");
    });
  }, [selectedSessionId, loadTerms]);

  const selectedTerm = terms.find((term) => term._id === selectedTermId);

  useEffect(() => {
    if (selectedTerm) {
      setEditStart(dateValue(selectedTerm.startDate));
      setEditEnd(dateValue(selectedTerm.endDate));
    }
  }, [selectedTerm]);

  async function runSave(action: () => Promise<void>, message: string) {
    try {
      setSaving(true);
      setError("");
      setNotice("");
      await action();
      setNotice(message);
    } catch (err: unknown) {
      setError(axios.isAxiosError(err) ? err.response?.data?.message || "The change could not be saved." : "The change could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function createSession() {
    await runSave(async () => {
      await api.post(`/super-admin/tenants/${schoolId}/academic/sessions`, {
        name: sessionName, startDate: sessionStart || null, endDate: sessionEnd || null,
        isCurrent: sessions.length === 0,
      });
      setSessionName(""); setSessionStart(""); setSessionEnd("");
      await loadSessions();
    }, "Academic session saved.");
  }

  async function makeCurrentSession(sessionId: string) {
    await runSave(async () => {
      await api.patch(`/super-admin/tenants/${schoolId}/academic/sessions/${sessionId}/current`);
      await loadSessions();
      await loadTerms(sessionId);
      setSelectedSessionId(sessionId);
    }, "Current academic session updated.");
  }

  async function createTerm() {
    if (!selectedSessionId) {
      setError("Create or select an academic session first.");
      return;
    }
    await runSave(async () => {
      await api.post(`/super-admin/tenants/${schoolId}/academic/terms`, {
        sessionId: selectedSessionId, name: termName,
        startDate: termStart || null, endDate: termEnd || null,
        isCurrent: terms.length === 0,
      });
      setTermStart(""); setTermEnd("");
      await loadTerms(selectedSessionId);
    }, "Term saved. If this completes the paid school's academic setup, subscription activation will be finalized automatically.");
  }

  async function saveTermDates() {
    if (!selectedTermId) return;
    await runSave(async () => {
      await api.patch(`/super-admin/tenants/${schoolId}/academic/terms/${selectedTermId}/dates`, {
        startDate: editStart || null, endDate: editEnd || null,
      });
      await loadTerms(selectedSessionId);
    }, "Term dates updated. EduTrack will retry pending termly activation automatically.");
  }

  async function makeCurrentTerm(termId: string) {
    await runSave(async () => {
      await api.patch(`/super-admin/tenants/${schoolId}/academic/terms/${termId}/current`);
      await loadTerms(selectedSessionId);
    }, "Current term updated.");
  }

  if (loading) return <PageLoader />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-white">School Academic Dates</h1>
          <p className="mt-1 text-sm text-slate-400">Manage this school's academic sessions, terms and closing dates as Super Admin.</p>
        </div>
        <button type="button" className="btn-secondary" onClick={() => router.push("/super-admin/tenants")}>Back to Tenants</button>
      </div>

      {error ? <div role="alert" className="rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-sm text-red-200">{error}</div> : null}
      {notice ? <div role="status" className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3 text-sm text-emerald-200">{notice}</div> : null}

      <SectionCard title="Academic Sessions" subtitle="Create the school's academic session and select its current session.">
        <div className="grid gap-3 md:grid-cols-3">
          <input className="input" placeholder="e.g. 2026/2027" value={sessionName} onChange={(e) => setSessionName(e.target.value)} />
          <label className="text-sm text-slate-400">Start date<input type="date" className="input mt-1" value={sessionStart} onChange={(e) => setSessionStart(e.target.value)} /></label>
          <label className="text-sm text-slate-400">End date<input type="date" className="input mt-1" value={sessionEnd} onChange={(e) => setSessionEnd(e.target.value)} /></label>
        </div>
        <button type="button" disabled={saving || !sessionName.trim()} onClick={createSession} className="btn-primary mt-3">{saving ? "Saving..." : "Add Session"}</button>
        <div className="mt-5 space-y-2">
          {sessions.map((session) => (
            <div key={session._id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 p-3">
              <div><p className="font-medium text-white">{session.name}</p><p className="text-xs text-slate-400">{dateValue(session.startDate) || "No start date"} – {dateValue(session.endDate) || "No end date"}</p></div>
              {session.isCurrent ? <span className="text-sm text-emerald-300">Current session</span> : <button type="button" disabled={saving} onClick={() => makeCurrentSession(session._id)} className="btn-secondary">Set Current</button>}
            </div>
          ))}
          {!sessions.length ? <p className="text-sm text-slate-400">No academic sessions configured yet.</p> : null}
        </div>
      </SectionCard>

      <SectionCard title="Terms and Closing Dates" subtitle="The current session must contain a term with a future closing date for termly subscription activation.">
        <label className="block text-sm text-slate-400">Academic session
          <select className="input mt-1" value={selectedSessionId} onChange={(e) => { setSelectedSessionId(e.target.value); setSelectedTermId(""); }}>
            <option value="">Select session</option>
            {sessions.map((session) => <option key={session._id} value={session._id}>{session.name}{session.isCurrent ? " (Current)" : ""}</option>)}
          </select>
        </label>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <label className="text-sm text-slate-400">Term name<input className="input mt-1" value={termName} onChange={(e) => setTermName(e.target.value)} /></label>
          <label className="text-sm text-slate-400">Term start date<input type="date" className="input mt-1" value={termStart} onChange={(e) => setTermStart(e.target.value)} /></label>
          <label className="text-sm text-slate-400">Term closing date<input type="date" className="input mt-1" value={termEnd} onChange={(e) => setTermEnd(e.target.value)} /></label>
        </div>
        <button type="button" disabled={saving || !selectedSessionId || !termName.trim()} onClick={createTerm} className="btn-primary mt-3">{saving ? "Saving..." : "Add Term"}</button>

        <div className="mt-5 space-y-2">
          {terms.map((term) => (
            <div key={term._id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 p-3">
              <div><p className="font-medium text-white">{term.name}</p><p className="text-xs text-slate-400">{dateValue(term.startDate) || "No start date"} – {dateValue(term.endDate) || "No closing date"}</p></div>
              <div className="flex gap-2">
                {term.isCurrent ? <span className="self-center text-sm text-emerald-300">Current</span> : <button type="button" disabled={saving} onClick={() => makeCurrentTerm(term._id)} className="btn-secondary">Set Current</button>}
                <button type="button" onClick={() => setSelectedTermId(term._id)} className="btn-secondary">Edit Dates</button>
              </div>
            </div>
          ))}
          {!terms.length && selectedSessionId ? <p className="text-sm text-slate-400">No terms configured for this session.</p> : null}
        </div>

        {selectedTerm ? <div className="mt-5 rounded-xl border border-cyan-400/20 bg-cyan-500/5 p-4">
          <h3 className="font-medium text-white">Update {selectedTerm.name}</h3>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <label className="text-sm text-slate-400">Start date<input type="date" className="input mt-1" value={editStart} onChange={(e) => setEditStart(e.target.value)} /></label>
            <label className="text-sm text-slate-400">Closing date<input type="date" className="input mt-1" value={editEnd} onChange={(e) => setEditEnd(e.target.value)} /></label>
          </div>
          <div className="mt-3 flex gap-2"><button type="button" disabled={saving} onClick={saveTermDates} className="btn-primary">Save Dates</button><button type="button" onClick={() => setSelectedTermId("")} className="btn-secondary">Cancel</button></div>
        </div> : null}
      </SectionCard>
    </div>
  );
}
