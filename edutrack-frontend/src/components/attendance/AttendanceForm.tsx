"use client";

import type {
  AttendanceFormValues,
  AttendanceStudentRow,
} from "../../types/attendance";

type AttendanceFormProps = {
  values: AttendanceFormValues;
  onStudentStatusChange: (
    studentId: string,
    status: "present" | "absent" | "late"
  ) => void;
  onSubmit: () => void;
  submitting?: boolean;
  submitLabel?: string;
};

export default function AttendanceForm({
  values,
  onStudentStatusChange,
  onSubmit,
  submitting = false,
  submitLabel = "Save Attendance",
}: AttendanceFormProps) {
  return (
    <div className="space-y-5 text-slate-800">
      <section className="rounded-2xl border border-slate-200 bg-slate-50 p-3 sm:p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Student Attendance
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              Select an attendance status for each student.
            </p>
          </div>

          <span className="shrink-0 rounded-full border border-slate-200 bg-white px-3 py-1 text-sm font-semibold text-slate-700">
            {values.records.length}
          </span>
        </div>

        {values.records.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center">
            <p className="text-sm font-semibold text-slate-800">
              No students loaded
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Select a class and load its attendance register.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {values.records.map(
              (student: AttendanceStudentRow, index: number) => (
                <div
                  key={student.studentId}
                  className="grid grid-cols-1 items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:grid-cols-[minmax(0,1fr)_190px] sm:gap-4 sm:p-4"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-cyan-100 bg-cyan-50 text-sm font-bold text-cyan-800">
                      {student.studentName?.trim()
                        ? student.studentName.trim().charAt(0).toUpperCase()
                        : index + 1}
                    </div>

                    <div className="min-w-0">
                      <p className="break-words text-sm font-semibold leading-5 text-slate-900">
                        {student.studentName?.trim() || `Student ${index + 1}`}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Student {index + 1}
                      </p>
                    </div>
                  </div>

                  <div className="min-w-0">
                    <label className="mb-1.5 block text-xs font-medium text-slate-600">
                      Attendance status
                    </label>

                    <select
                      aria-label={`Attendance status for ${student.studentName || `student ${index + 1}`}`}
                      name={`status-${student.studentId}`}
                      value={student.status}
                      onChange={(event) =>
                        onStudentStatusChange(
                          student.studentId,
                          event.target.value as "present" | "absent" | "late"
                        )
                      }
                      className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20"
                    >
                      <option value="present">Present</option>
                      <option value="absent">Absent</option>
                      <option value="late">Late</option>
                    </select>
                  </div>
                </div>
              )
            )}
          </div>
        )}
      </section>

      <button
        type="button"
        onClick={onSubmit}
        disabled={submitting || values.records.length === 0}
        className="btn-primary w-full rounded-xl px-5 py-3 font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 md:w-auto"
      >
        {submitting ? "Saving attendance..." : submitLabel}
      </button>
    </div>
  );
}
