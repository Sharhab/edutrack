import { z } from "zod";

export const businessUserSchema = z.object({
  userId: z.string().min(1),
  role: z.enum(["owner", "manager", "cashier", "inventory_officer", "accountant", "viewer"]),
});

export const updateBusinessUserSchema = z.object({
  role: z.enum(["owner", "manager", "cashier", "inventory_officer", "accountant", "viewer"]).optional(),
  isActive: z.boolean().optional(),
}).refine((data) => Object.keys(data).length > 0, "Provide a role or active status");
