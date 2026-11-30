import { z } from "zod";

export const supplierSchema = z.object({
  name: z.string().trim().min(2).max(160),
  contactPerson: z.string().trim().max(120).optional().default(""),
  phone: z.string().trim().max(40).optional().default(""),
  email: z.string().trim().email().max(160).or(z.literal("")).optional().default(""),
  address: z.string().trim().max(500).optional().default(""),
  notes: z.string().trim().max(1000).optional().default(""),
});

export const updateSupplierSchema = supplierSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  "Provide at least one field to update"
);

export const createPurchaseSchema = z.object({
  supplierId: z.string().nullable().optional(),
  items: z.array(z.object({
    productId: z.string().min(1),
    quantity: z.number().finite().positive(),
    unitCost: z.number().finite().min(0),
  })).min(1).max(200),
  additionalCost: z.number().finite().min(0).optional().default(0),
  amountPaid: z.number().finite().min(0).optional().default(0),
  note: z.string().trim().max(500).optional().default(""),
}).refine((value) => value.items.every((item) => item.productId), "Every purchase item requires a product ID");

export const purchasePaymentSchema = z.object({
  amount: z.number().finite().positive(),
});
