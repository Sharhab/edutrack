import { businessUserSchema, updateBusinessUserSchema } from "./business-users.validation.js";
import { addBusinessUser, listBusinessUsers, updateBusinessUser } from "./business-users.service.js";

export async function businessUsersHandler(req, res) {
  if (req.method === "POST") {
    const data = await addBusinessUser(businessUserSchema.parse(req.body), req.business, req.user._id);
    return res.status(201).json({ success: true, message: "Business staff member assigned", data });
  }
  const data = await listBusinessUsers(req.business);
  return res.json({ success: true, data });
}

export async function updateBusinessUserHandler(req, res) {
  const data = await updateBusinessUser(req.params.membershipId, updateBusinessUserSchema.parse(req.body), req.business);
  return res.json({ success: true, message: "Business staff member updated", data });
}
