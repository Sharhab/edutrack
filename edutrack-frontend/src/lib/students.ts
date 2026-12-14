import api from "./axios";
import { Student, StudentFormValues } from "../types/student";

/**
 * =========================
 * GET STUDENTS
 * =========================
 */
export async function getStudents(params?: {
  search?: string;
  classId?: string;
  status?: string;
}): Promise<Student[]> {
  const { data } = await api.get("/students", { params });
  return data?.data || [];
}

/**
 * =========================
 * CREATE STUDENT
 * =========================
 */
export async function createStudent(
  payload: StudentFormValues
): Promise<Student> {
  const requestBody = normalizeStudentPayload(payload);

  const { data } = await api.post("/students", requestBody);
  return data?.data || data;
}

/**
 * =========================
 * UPDATE STUDENT
 * =========================
 */
export async function updateStudent(
  id: string,
  payload: StudentFormValues
): Promise<Student> {
  const requestBody = normalizeStudentPayload(payload);

  const { data } = await api.put(`/students/${id}`, requestBody);
  return data?.data || data;
}

/**
 * =========================
 * DELETE STUDENT
 * =========================
 */
export async function deleteStudent(id: string) {
  const { data } = await api.delete(`/students/${id}`);
  return data?.data || data;
}

/**
 * =========================
 * SAFE NORMALIZER (IMPORTANT)
 * =========================
 * Prevents sending empty strings that break Mongo logic
 */
function normalizeStudentPayload(payload: StudentFormValues) {
  return {
    ...payload,

    // IDs (prevent empty string bugs)
    classId: payload.classId || undefined,
    parentId: payload.parentId || undefined,

    // Optional identity fields
    nin: (payload as any).nin || undefined,
    birthCertificateNo: (payload as any).birthCertificateNo || undefined,

    // Academic
    entryType: (payload as any).entryType || "new",
    previousSchool: (payload as any).previousSchool || undefined,

    // Location
    stateOfOrigin: (payload as any).stateOfOrigin || undefined,
    lga: (payload as any).lga || undefined,

    // Health
    bloodGroup: (payload as any).bloodGroup || undefined,
    genotype: (payload as any).genotype || undefined,

    // Emergency
    emergencyName: (payload as any).emergencyName || undefined,
    emergencyPhone: (payload as any).emergencyPhone || undefined,

    // Ensure status consistency
    status: (payload as any).status || "active",
  };
}


export type StudentLoginCredential = {
  studentId: string;
  admissionNumber: string;
  student: string;
  accountCreated: boolean;
  credentials?: {
    admissionNumber: string;
    temporaryPassword: string;
    loginMethod: "admissionNumber";
  };
  message?: string;
};

export type GenerateStudentLoginsResponse = {
  processed: number;
  created: number;
  failed: number;
  hasMore: boolean;
  remaining: number;
  results: StudentLoginCredential[];
};

export async function generateStudentLoginAccounts(): Promise<GenerateStudentLoginsResponse> {
  const { data } = await api.post("/students/login-accounts/generate");
  return data.data;
}

export async function resetStudentPassword(
  id: string,
  temporaryPassword: string
) {
  const { data } = await api.post(
    `/students/${id}/reset-password`,
    { temporaryPassword }
  );

  return data?.data ?? data;
}


export type RegeneratedStudentCredential = {
  studentId: string;
  student: string;
  admissionNumber: string;
  className?: string;
  success: boolean;
  credentials?: {
    admissionNumber: string;
    temporaryPassword: string;
    loginMethod: "admissionNumber";
  };
  message?: string;
};

export type RegenerateStudentLoginsResponse = {
  processed: number;
  regenerated: number;
  failed: number;
  offset: number;
  nextOffset: number;
  hasMore: boolean;
  remaining: number;
  results: RegeneratedStudentCredential[];
};

export async function regenerateStudentLoginCredentials(params: {
  classId?: string;
  offset?: number;
}): Promise<RegenerateStudentLoginsResponse> {
  const { data } = await api.post(
    "/students/login-accounts/regenerate",
    params
  );

  return data.data;
}


/** Download the authenticated school's student register as CSV. */
export async function exportStudents(params?: {
  search?: string;
  classId?: string;
  status?: string;
}) {
  const response = await api.get("/students/export", {
    params,
    responseType: "blob",
  });
  const blob = new Blob([response.data], { type: "text/csv;charset=utf-8;" });
  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `edutrack-student-register-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.URL.revokeObjectURL(url);
}


export type StudentClassAssignment = {
  admissionNumber: string;
  className: string;
};

export async function bulkAssignStudentClasses(assignments: StudentClassAssignment[]) {
  const { data } = await api.post("/students/bulk-class-assign", { assignments });
  return data?.data ?? data;
}
