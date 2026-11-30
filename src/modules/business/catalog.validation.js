import { z } from "zod";

export const categorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(500).optional().default(""),
});

export const productSchema = z.object({
  categoryId: z.string().nullable().optional(),
  name: z.string().trim().min(2).max(160),
  sku: z.string().trim().max(60).optional().default(""),
  barcode: z.string().trim().max(100).optional().default(""),
  description: z.string().trim().max(1000).optional().default(""),
  unit: z.string().trim().min(1).max(30).optional().default("piece"),
  costPrice: z.number().finite().min(0),
  sellingPrice: z.number().finite().min(0),
  trackInventory: z.boolean().optional().default(true),
  allowNegativeStock: z.boolean().optional().default(false),
});

export const updateProductSchema = productSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  "Provide at least one field to update"
);

export const stockAdjustmentSchema = z.object({
  productId: z.string().min(1),
  type: z.enum(["opening", "adjustment_in", "adjustment_out"]),
  quantity: z.number().finite().positive(),
  note: z.string().trim().max(500).optional().default(""),
});
