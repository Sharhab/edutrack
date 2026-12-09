

"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import api from "../../../../lib/axios";
import { useTenant } from "../../../../components/tenant/TenantProvider";
import {
  Award,
  CheckCircle2,
  LoaderCircle,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from "lucide-react";

type GradeBand = {
  grade: string;
  minScore: number;
  maxScore: number;
  remark: string;
};

type Scope = "school" | "level" | "class";
type ClassItem = { _id: string; name: string; level?: string };
type GradingScaleResponse = { configured: boolean; bands: GradeBand[]; updatedAt?: string | null; scope?: Scope; inherited?: boolean; };

const DEFAULT_BANDS: GradeBand[] = [
  { grade: "F", minScore: 0, maxScore: 39, remark: "Fail" },
  { grade: "E", minScore: 40, maxScore: 44, remark: "Pass" },
  { grade: "D", minScore: 45, maxScore: 49, remark: "Fair" },
  { grade: "C", minScore: 50, maxScore: 59, remark: "Good" },
  { grade: "B", minScore: 60, maxScore: 69, remark: "Very Good" },
  { grade: "A", minScore: 70, maxScore: 100, remark: "Excellent" },
];

function isValidScale(bands: GradeBand[]) {
  if (!Array.isArray(bands) || bands.length === 0) return false;

  const sorted = [...bands].sort((a, b) => a.minScore - b.minScore);
  const labels = new Set<string>();

  for (const band of sorted) {
    if (
      !band.grade?.trim() ||
      !band.remark?.trim() ||
      !Number.isFinite(band.minScore) ||
      !Number.isFinite(band.maxScore) ||
      band.minScore < 0 ||
      band.maxScore > 100 ||
      band.minScore >= band.maxScore
    ) {
      return false;
    }

    const label = band.grade.trim().toLowerCase();
    if (labels.has(label)) return false;
    labels.add(label);
  }

  if (sorted[0].minScore !== 0 || sorted[sorted.length - 1].maxScore !== 100) {
    return false;
  }

  return sorted.every((band, index) => {
    if (index === 0) return true;
    return band.minScore === sorted[index - 1].maxScore + 1;
  });
}

function validateBands(bands: GradeBand[]) {
  if (!bands.length) return "Add at least one grade band.";

  const sorted = [...bands].sort((a, b) => a.minScore - b.minScore);
  const labels = new Set<string>();

  for (const band of sorted) {
    if (!band.grade.trim() || !band.remark.trim()) {
      return "Complete the grade label and remark for every row.";
    }

    const label = band.grade.trim().toLowerCase();
    if (labels.has(label)) return `Grade "${band.grade}" is duplicated.`;
    labels.add(label);

    if (
      !Number.isFinite(band.minScore) ||
      !Number.isFinite(band.maxScore) ||
      band.minScore < 0 ||
      band.maxScore > 100 ||
      band.minScore >= band.maxScore
    ) {
      return `Enter a valid score range for grade ${band.grade}.`;
    }
  }

  if (sorted[0].minScore !== 0) {
    return "The grading scale must start at 0 so every score can be graded.";
  }

  if (sorted[sorted.length - 1].maxScore !== 100) {
    return "The grading scale must end at 100 so every score can be graded.";
  }

  for (let i = 1; i < sorted.length; i++) {
    const previous = sorted[i - 1];
    const current = sorted[i];

    if (current.minScore <= previous.maxScore) {
      return `Grades ${previous.grade} and ${current.grade} overlap. Use non-overlapping inclusive ranges.`;
    }

    if (current.minScore !== previous.maxScore + 1) {
      return `There is a gap between ${previous.grade} (ending at ${previous.maxScore}) and ${current.grade} (starting at ${current.minScore}). Every score must belong to a grade band.`;
    }
  }

  return null;
}

export default function GradingScalePage() {
  const { tenant } = useTenant();
  const brandColor = tenant?.themeColor || "#06b6d4";

  const [bands, setBands] = useState<GradeBand[]>(DEFAULT_BANDS);
  const [scope, setScope] = useState<Scope>("school");
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [selectedClassId, setSelectedClassId] = useState("");
  const [selectedLevel, setSelectedLevel] = useState("");
  const [classesReady, setClassesReady] = useState(false);
  const [inherited, setInherited] = useState(false);
  const requestId = useRef(0);
  const levels = useMemo(() => Array.from(new Set(classes.map((item) => item.level?.trim()).filter((item): item is string => Boolean(item)))).sort(), [classes]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [configured, setConfigured] = useState(false);
  const [needsReview, setNeedsReview] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    let active = true;
    api.get("/classes").then((response) => { if (active) setClasses(Array.isArray(response.data?.data) ? response.data.data : []); }).catch((err: any) => { if (active) setError(err?.response?.data?.message || "Unable to load classes."); }).finally(() => { if (active) setClassesReady(true); });
    return () => { active = false; };
  }, []);

  const loadScale = useCallback(async () => {
    if ((scope === "class" && !selectedClassId) || (scope === "level" && !selectedLevel)) { requestId.current += 1; setBands(DEFAULT_BANDS.map((band) => ({ ...band }))); setConfigured(false); setInherited(false); setNeedsReview(false); setLoading(false); return; }
    const currentRequestId = ++requestId.current;
    setLoading(true); setError(""); setSuccess(""); setNeedsReview(false);
    try {
      const params = scope === "class" ? "?classId=" + encodeURIComponent(selectedClassId) : scope === "level" ? "?level=" + encodeURIComponent(selectedLevel) : "";
      const response = await api.get("/grading-scale" + params);
      if (currentRequestId !== requestId.current) return;
      const data: GradingScaleResponse = response.data?.data ?? response.data;
      setInherited(Boolean(data.inherited));
      if (data.configured && Array.isArray(data.bands) && data.bands.length) {
        if (isValidScale(data.bands)) { setBands([...data.bands].sort((x, y) => x.minScore - y.minScore)); setConfigured(true); }
        else { setBands(DEFAULT_BANDS.map((band) => ({ ...band }))); setConfigured(false); setNeedsReview(true); }
      } else { setBands(DEFAULT_BANDS.map((band) => ({ ...band }))); setConfigured(false); }
    } catch (err: any) { if (currentRequestId === requestId.current) setError(err?.response?.data?.message || "Unable to load grading scale."); }
    finally { if (currentRequestId === requestId.current) setLoading(false); }
  }, [scope, selectedClassId, selectedLevel]);

  useEffect(() => { if (classesReady) void loadScale(); }, [classesReady, loadScale]);
  useEffect(() => () => { requestId.current += 1; }, []);
  function updateBand(
    index: number,
    field: keyof GradeBand,
    value: string
  ) {
    setBands((current) =>
      current.map((band, i) => {
        if (i !== index) return band;

        if (field === "minScore" || field === "maxScore") {
          return {
            ...band,
            [field]: value === "" ? Number.NaN : Number(value),
          };
        }

        return { ...band, [field]: value };
      })
    );

    setError("");
    setSuccess("");
  }

  function addBand() {
    if (bands.length >= 12) {
      setError("You can configure up to 12 grade bands.");
      return;
    }

    setBands((current) => [
      ...current,
      {
        grade: "",
        minScore: 0,
        maxScore: 0,
        remark: "",
      },
    ]);

    setError("");
    setSuccess("");
  }

  function removeBand(index: number) {
    setBands((current) => current.filter((_, i) => i !== index));
    setError("");
    setSuccess("");
  }

  async function saveScale() {
    const validationError = validateBands(bands);
    if (scope === "class" && !selectedClassId) { setError("Select a class."); return; }
    if (scope === "level" && !selectedLevel) { setError("Select an academic level."); return; }

    if (validationError) {
      setError(validationError);
      setSuccess("");
      return;
    }

    const saveScope = scope; const saveClassId = selectedClassId; const saveLevel = selectedLevel;
    const payload: Record<string, unknown> = { scope: saveScope, bands: [...bands].sort((a, b) => a.minScore - b.minScore) };
    if (saveScope === "class") payload.classId = saveClassId;
    if (saveScope === "level") payload.level = saveLevel;
    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const response = await api.put("/grading-scale", payload);

      if (saveScope !== scope || saveClassId !== selectedClassId || saveLevel !== selectedLevel) return;
      const data: GradingScaleResponse =
        response.data?.data ?? response.data;

      if (data.bands?.length) {
        setBands(
          [...data.bands].sort((a, b) => a.minScore - b.minScore)
        );
      }

      setConfigured(true);
      setInherited(false);
      setNeedsReview(false);
      setInherited(false);
      setSuccess("Grading scale saved successfully for this scope.");
    } catch (err: any) {
      if (saveScope === scope && saveClassId === selectedClassId && saveLevel === selectedLevel) setError(err?.response?.data?.message || "Unable to save grading scale.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8">
      <header
        className="relative overflow-hidden rounded-2xl p-6 text-white shadow-sm sm:p-8"
        style={{ backgroundColor: brandColor }}
      >
        <div className="pointer-events-none absolute -right-10 -top-16 h-56 w-56 rounded-full border-[30px] border-white/10" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            {tenant?.logoUrl ? (
              <img
                src={tenant.logoUrl}
                alt={`${tenant.schoolName || "School"} logo`}
                className="h-14 w-14 rounded-xl border border-white/30 bg-white object-contain p-1"
              />
            ) : (
              <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-white/15">
                <Award size={30} />
              </div>
            )}

            <div>
              <p className="text-sm font-medium text-white/80">
                {tenant?.schoolName || "EduTrack"}
              </p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
                Grading Scale
              </h1>
              <p className="mt-2 max-w-xl text-sm leading-6 text-white/85">
                Set the grades and performance remarks used by your school.
              </p>
            </div>
          </div>

          <span className="inline-flex w-fit items-center gap-2 rounded-full bg-white/15 px-3 py-2 text-sm font-medium">
            <span
              className={`h-2 w-2 rounded-full ${
                configured ? "bg-green-300" : "bg-amber-300"
              }`}
            />
            {configured ? "Scale saved" : "Not yet saved"}
          </span>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {success && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800"
        >
          <CheckCircle2 size={18} />
          {success}
        </div>
      )}

      <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-semibold text-gray-900">Apply grading scale to</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => setScope("school")} className="rounded-lg border px-4 py-2">Whole school</button>
          <button type="button" onClick={() => setScope("level")} className="rounded-lg border px-4 py-2">Academic level</button>
          <button type="button" onClick={() => setScope("class")} className="rounded-lg border px-4 py-2">Class</button>
        </div>
        {scope === "level" && <select value={selectedLevel} onChange={(e) => setSelectedLevel(e.target.value)} className="mt-3 w-full max-w-md rounded-lg border p-3"><option value="">Select academic level</option>{levels.map((level) => <option key={level} value={level}>{level}</option>)}</select>}
        {scope === "class" && <select value={selectedClassId} onChange={(e) => setSelectedClassId(e.target.value)} className="mt-3 w-full max-w-md rounded-lg border p-3"><option value="">Select class</option>{classes.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}</select>}
        {inherited && <p className="mt-2 text-sm text-sky-800">Using an inherited scale. Saving creates an override.</p>}
      </section>

      {needsReview && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">
          Your saved grading scale appears incomplete. A recommended
          six-grade setup is shown below. Review it and save to replace
          the incomplete configuration.
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-gray-100 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">
              Grade bands
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              Choose your own grade ranges. Together, they must cover every score from 0 to 100 without gaps or overlaps.
            </p>
          </div>

          <button
            type="button"
            onClick={addBand}
            disabled={loading || saving || bands.length >= 12}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
            style={{ borderColor: brandColor, color: brandColor }}
          >
            <Plus size={17} />
            Add grade
          </button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-3 p-12 text-sm text-gray-500">
            <LoaderCircle size={20} className="animate-spin" />
            Loading grading scale...
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left">
                <thead className="bg-gray-50 text-xs font-semibold uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="px-6 py-4">Grade</th>
                    <th className="px-4 py-4">Minimum score</th>
                    <th className="px-4 py-4">Maximum score</th>
                    <th className="px-4 py-4">Performance remark</th>
                    <th className="px-4 py-4 text-right"> </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {bands.map((band, index) => (
                    <tr key={index} className="hover:bg-gray-50/70">
                      <td className="px-6 py-3">
                        <input
                          aria-label={`Grade label ${index + 1}`}
                          value={band.grade}
                          onChange={(e) =>
                            updateBand(index, "grade", e.target.value)
                          }
                          placeholder="e.g. A"
                          className="w-24 rounded-lg border border-gray-200 px-3 py-2.5 text-sm font-semibold text-gray-900 outline-none focus:ring-2"
                          style={{ "--tw-ring-color": brandColor } as React.CSSProperties}
                        />
                      </td>
                      <td className="px-4 py-3">
                        <input
                          aria-label={`Minimum score ${index + 1}`}
                          type="number"
                          min={0}
                          max={100}
                          value={Number.isNaN(band.minScore) ? "" : band.minScore}
                          onChange={(e) =>
                            updateBand(index, "minScore", e.target.value)
                          }
                          className="w-28 rounded-lg border border-gray-200 px-3 py-2.5 text-sm text-gray-900 outline-none focus:ring-2"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <input
                          aria-label={`Maximum score ${index + 1}`}
                          type="number"
                          min={0}
                          max={100}
                          value={Number.isNaN(band.maxScore) ? "" : band.maxScore}
                          onChange={(e) =>
                            updateBand(index, "maxScore", e.target.value)
                          }
                          className="w-28 rounded-lg border border-gray-200 px-3 py-2.5 text-sm text-gray-900 outline-none focus:ring-2"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <input
                          aria-label={`Remark ${index + 1}`}
                          value={band.remark}
                          onChange={(e) =>
                            updateBand(index, "remark", e.target.value)
                          }
                          placeholder="e.g. Excellent"
                          className="w-full min-w-40 rounded-lg border border-gray-200 px-3 py-2.5 text-sm text-gray-900 outline-none focus:ring-2"
                        />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => removeBand(index)}
                          disabled={saving}
                          aria-label={`Remove grade ${index + 1}`}
                          className="rounded-lg p-2 text-gray-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                        >
                          <Trash2 size={17} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="space-y-4 p-4 md:hidden">
              {bands.map((band, index) => (
                <article
                  key={index}
                  className="rounded-xl border border-gray-200 p-4"
                >
                  <div className="mb-4 flex items-center justify-between">
                    <span
                      className="rounded-lg px-3 py-1.5 text-sm font-bold"
                      style={{
                        backgroundColor: `${brandColor}18`,
                        color: brandColor,
                      }}
                    >
                      Grade {index + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeBand(index)}
                      disabled={saving}
                      className="inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-sm text-red-600 hover:bg-red-50 disabled:opacity-40"
                    >
                      <Trash2 size={16} />
                      Remove
                    </button>
                  </div>

                  <div className="space-y-3">
                    <label className="block text-sm font-medium text-gray-700">
                      Grade label
                      <input
                        value={band.grade}
                        onChange={(e) =>
                          updateBand(index, "grade", e.target.value)
                        }
                        placeholder="e.g. A"
                        className="mt-1.5 w-full rounded-lg border border-gray-200 px-3 py-3 text-base text-gray-900 outline-none focus:ring-2"
                      />
                    </label>

                    <div className="grid grid-cols-2 gap-3">
                      <label className="block text-sm font-medium text-gray-700">
                        Minimum score
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={Number.isNaN(band.minScore) ? "" : band.minScore}
                          onChange={(e) =>
                            updateBand(index, "minScore", e.target.value)
                          }
                          className="mt-1.5 w-full rounded-lg border border-gray-200 px-3 py-3 text-base text-gray-900 outline-none focus:ring-2"
                        />
                      </label>
                      <label className="block text-sm font-medium text-gray-700">
                        Maximum score
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={Number.isNaN(band.maxScore) ? "" : band.maxScore}
                          onChange={(e) =>
                            updateBand(index, "maxScore", e.target.value)
                          }
                          className="mt-1.5 w-full rounded-lg border border-gray-200 px-3 py-3 text-base text-gray-900 outline-none focus:ring-2"
                        />
                      </label>
                    </div>

                    <label className="block text-sm font-medium text-gray-700">
                      Performance remark
                      <input
                        value={band.remark}
                        onChange={(e) =>
                          updateBand(index, "remark", e.target.value)
                        }
                        placeholder="e.g. Excellent"
                        className="mt-1.5 w-full rounded-lg border border-gray-200 px-3 py-3 text-base text-gray-900 outline-none focus:ring-2"
                      />
                    </label>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}

        <div className="border-t border-gray-100 bg-gray-50/80 p-4 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm leading-6 text-gray-500">
              {bands.length} grade band{bands.length === 1 ? "" : "s"} ·
              Ranges are inclusive and must cover 0–100 without gaps or overlaps.
            </p>

            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={() => {
                  setBands(DEFAULT_BANDS.map((band) => ({ ...band })));
                  setError("");
                  setSuccess("");
                }}
                disabled={loading || saving}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                <RotateCcw size={16} />
                Use defaults
              </button>

              <button
                type="button"
                onClick={saveScale}
                disabled={loading || saving}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                style={{ backgroundColor: brandColor }}
              >
                {saving ? (
                  <LoaderCircle size={17} className="animate-spin" />
                ) : (
                  <Save size={17} />
                )}
                {saving ? "Saving..." : "Save grading scale"}
              </button>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
