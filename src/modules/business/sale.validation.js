import { z } from "zod";

const paymentSchema = z.object({
  method: z.enum(["cash", "bank_transfer", "pos", "other"]),
  amount: z.number().finite().positive(),
  reference: z.string().trim().max(120).optional().default(""),
});

export const createSaleSchema = z.object({
  idempotencyKey: z.string().trim().min(8).max(120),
  items: z.array(z.object({
    productId: z.string().min(1),
    quantity: z.number().finite().positive(),
  })).min(1).max(100),
  discount: z.number().finite().min(0).optional().default(0),
  payments: z.array(paymentSchema).max(10).optional().default([]),
  customer: z.object({
    name: z.string().trim().max(120).optional().default(""),
    phone: z.string().trim().max(40).optional().default(""),
    studentId: z.string().nullable().optional(),
    parentId: z.string().nullable().optional(),
  }).optional().default({}),
  note: z.string().trim().max(500).optional().default(""),
}).refine((value) => value.items.every((item) => item.productId), "Every sale item requires a product ID");
