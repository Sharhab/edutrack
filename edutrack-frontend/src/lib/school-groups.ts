import api from "./axios";

export type GroupRole = "owner" | "group_admin" | "branch_admin";
export type BillingCycle = "monthly" | "termly" | "annually";

export type SchoolGroup = {
  id?: string;
  _id?: string;
  name: string;
  slug: string;
  status: string;
  sharedBranding?: {
    name?: string;
    logo?: string;
    motto?: string;
    themeColor?: string;
    brandColors?: Record<string, string>;
  };
  role: GroupRole;
  branchIds?: string[];
};

export type GroupBranch = {
  _id: string;
  name: string;
  slug: string;
  email: string;
  phone?: string;
  address?: string;
  principalName?: string;
  isActive?: boolean;
};

export type GroupBillingQuote = {
  groupId: string;
  billingCycle: BillingCycle;
  currency: "NGN";
  totalStudents: number;
  amount: number | null;
  supported: boolean;
  customPricingRequired: boolean;
  billingRequired?: boolean;
  note?: string;
  reason?: string | null;
  branchBreakdown: Array<{
    schoolId: string;
    branchName: string;
    activeStudentCount: number;
    usedDeclaredCount: boolean;
  }>;
};

type ApiEnvelope<T> = { success: boolean; data: T; message?: string };

export async function listMySchoolGroups(): Promise<Array<{ group: SchoolGroup; role: GroupRole; branchIds: string[] }>> {
  const { data } = await api.get<ApiEnvelope<Array<{ group: SchoolGroup; role: GroupRole; branchIds: string[] }>>>("/school-groups/mine");
  return data.data || [];
}

export async function createSchoolGroup(payload: {
  name: string;
  slug?: string;
  sharedBranding?: SchoolGroup["sharedBranding"];
}): Promise<SchoolGroup> {
  const { data } = await api.post<ApiEnvelope<SchoolGroup>>("/school-groups", payload);
  return data.data;
}

export async function getSchoolGroup(groupId: string): Promise<SchoolGroup> {
  const { data } = await api.get<ApiEnvelope<SchoolGroup>>(`/school-groups/${groupId}`);
  return data.data;
}

export async function listGroupBranches(groupId: string): Promise<GroupBranch[]> {
  const { data } = await api.get<ApiEnvelope<GroupBranch[]>>(`/school-groups/${groupId}/branches`);
  return data.data || [];
}

export async function createGroupBranch(groupId: string, payload: {
  name: string; slug?: string; email: string; phone?: string; address?: string;
  principalName?: string; declaredStudentCount?: number; adminEmail: string;
  adminFirstName: string; adminLastName: string; adminPassword: string;
}): Promise<{ branch: GroupBranch; administrator: { id: string; email: string; firstName: string; lastName: string } }> {
  const { data } = await api.post<ApiEnvelope<{ branch: GroupBranch; administrator: { id: string; email: string; firstName: string; lastName: string } }>>(`/school-groups/${groupId}/branches`, payload);
  return data.data;
}

export async function getGroupBillingQuote(groupId: string, billingCycle: BillingCycle): Promise<GroupBillingQuote> {
  const { data } = await api.get<ApiEnvelope<GroupBillingQuote>>(`/school-groups/${groupId}/billing/quote`, { params: { billingCycle } });
  return data.data;
}

export async function initializeGroupCheckout(groupId: string, billingCycle: BillingCycle, email?: string) {
  const { data } = await api.post<ApiEnvelope<{ authorizationUrl: string; reference: string; accessCode?: string; snapshotId: string }>>(
    `/school-groups/${groupId}/billing/checkout`, { billingCycle, email }
  );
  return data.data;
}

export async function verifyGroupCheckout(groupId: string, reference: string) {
  const { data } = await api.get<ApiEnvelope<{ reference: string; status: string; reconciled: boolean }>>(
    `/school-groups/${groupId}/billing/verify/${encodeURIComponent(reference)}`
  );
  return data.data;
}


export async function switchToGroupBranch(groupId: string, branchId: string): Promise<{
  token: string;
  context: { groupId: string; branchId: string; branchName: string; branchSlug: string };
}> {
  const { data } = await api.post<{
    success: boolean;
    token: string;
    context: { groupId: string; branchId: string; branchName: string; branchSlug: string };
  }>(`/school-groups/${groupId}/branches/${branchId}/switch-context`);
  if (!data?.token) throw new Error("The server did not return a branch session.");
  return { token: data.token, context: data.context };
}

export async function returnToHomeSchool(groupId: string): Promise<{
  token: string;
  context: { schoolId: string; groupId: null; branchId: null };
}> {
  const { data } = await api.post<{
    success: boolean;
    token: string;
    context: { schoolId: string; groupId: null; branchId: null };
  }>(`/school-groups/${groupId}/return-home`);
  if (!data?.token) throw new Error("The server did not return your original school session.");
  return { token: data.token, context: data.context };
}
