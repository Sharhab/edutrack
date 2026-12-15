import { updateSchoolSchema } from "../schools/school.validation.js";
import { createSessionSchema } from "../sessions/session.validation.js";
import { createTermSchema, updateTermDatesSchema } from "../terms/term.validation.js";
import { createSession, listSessions, setCurrentSession } from "../sessions/session.service.js";
import { createTerm, listTerms, setCurrentTerm, updateTermDates } from "../terms/term.service.js";
import { controlTenantSchema } from "./super-admin.validation.js";
import {
  controlTenant,
  deleteTenant,
  getSuperAdminDashboard,
  getTenantById,
  getTenants,
  updateTenant,
  getSchoolMonitoring,
  getSchoolAdminAccounts,
  resetSchoolAdminPassword,
} from "./super-admin.service.js";

export async function superAdminDashboardHandler(req, res) {
  const data = await getSuperAdminDashboard();

  res.json({
    success: true,
    message: "Super admin dashboard fetched successfully",
    data,
  });
}

export async function listTenantsHandler(req, res) {
  const data = await getTenants();

  res.json({
    success: true,
    message: "Tenants fetched successfully",
    data,
  });
}

export async function listSchoolAdminsHandler(req, res) {
  const data = await getSchoolAdminAccounts(req.params.id);
  res.json({
    success: true,
    message: "School administrators fetched successfully",
    data,
  });
}

export async function resetSchoolAdminPasswordHandler(req, res) {
  const data = await resetSchoolAdminPassword({
    schoolId: req.params.id,
    adminUserId: req.params.adminId,
  });
  res.json({
    success: true,
    message: "School administrator password reset successfully",
    data,
  });
}

export async function getTenantHandler(req, res) {
  const data = await getTenantById(req.params.id);

  res.json({
    success: true,
    message: "Tenant fetched successfully",
    data,
  });
}

export async function updateTenantHandler(req, res) {
  const parsed = updateSchoolSchema.parse(req.body);
  const data = await updateTenant(req.params.id, parsed);

  res.json({
    success: true,
    message: "Tenant updated successfully",
    data,
  });
}

export async function deleteTenantHandler(req, res) {
  const data = await deleteTenant(req.params.id);

  res.json({
    success: true,
    message: "Tenant deleted successfully",
    data,
  });
}

export async function controlTenantHandler(req, res) {
  const parsed = controlTenantSchema.parse(req.body);
  const data = await controlTenant(req.params.id, parsed);

  res.json({
    success: true,
    message: "Tenant control updated successfully",
    data,
  });
}
export async function schoolMonitoringHandler(req, res) {
  const data = await getSchoolMonitoring();

  res.json({
    success: true,
    message: "School monitoring data fetched successfully",
    data,
  });
}


// Super Admin academic-period management. The target school is resolved
// explicitly from the tenant ID; these handlers do not rely on tenant middleware.
export async function listTenantSessionsHandler(req, res) {
  const data = await listSessions(req.params.id);
  res.json({ success: true, data });
}

export async function createTenantSessionHandler(req, res) {
  const parsed = createSessionSchema.parse(req.body);
  const data = await createSession(parsed, req.params.id);
  res.status(201).json({ success: true, message: "School session created", data });
}

export async function setTenantCurrentSessionHandler(req, res) {
  const data = await setCurrentSession(req.params.sessionId, req.params.id);
  res.json({ success: true, message: "Current session updated", data });
}

export async function listTenantTermsHandler(req, res) {
  const sessionId = req.query.sessionId ? String(req.query.sessionId) : undefined;
  const data = await listTerms(req.params.id, sessionId);
  res.json({ success: true, data });
}

export async function createTenantTermHandler(req, res) {
  const parsed = createTermSchema.parse(req.body);
  const data = await createTerm(parsed, req.params.id);
  res.status(201).json({ success: true, message: "School term created", data });
}

export async function updateTenantTermDatesHandler(req, res) {
  const parsed = updateTermDatesSchema.parse(req.body);
  const data = await updateTermDates(req.params.termId, req.params.id, parsed);
  res.json({ success: true, message: "Term dates updated", data });
}

export async function setTenantCurrentTermHandler(req, res) {
  const data = await setCurrentTerm(req.params.termId, req.params.id);
  res.json({ success: true, message: "Current term updated", data });
}
