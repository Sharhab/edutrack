import { z } from "zod";

const businessTypes = ["general", "uniform_shop", "bookshop", "canteen", "clinic", "pharmacy", "printing", "other"];

export const createBusinessSchema = z.object({
  name: z.string().trim().min(2).max(120),
  businessType: z.enum(businessTypes).optional().default("general"),
  description: z.string().trim().max(1000).optional().default(""),
  ownershipType: z.enum(["school_owned", "independent"]).optional().default("school_owned"),
  currency: z.string().trim().length(3).optional().default("NGN"),
  allowStudentPurchases: z.boolean().optional().default(false),
  allowParentPurchases: z.boolean().optional().default(false),
});

export const updateBusinessSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  businessType: z.enum(businessTypes).optional(),
  description: z.string().trim().max(1000).optional(),
  ownershipType: z.enum(["school_owned", "independent"]).optional(),
  currency: z.string().trim().length(3).optional(),
  allowStudentPurchases: z.boolean().optional(),
  allowParentPurchases: z.boolean().optional(),
  status: z.enum(["active", "inactive"]).optional(),
}).refine((value) => Object.keys(value).length > 0, "Provide at least one field to update");
