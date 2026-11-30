import { z } from "zod";

export const createExpenseSchema = z.object({
  category: z.string().trim().min(2).max(80),
  description: z.string().trim().min(2).max(500),
  amount: z.number().finite().positive(),
  paymentMethod: z.enum(["cash", "bank_transfer", "pos", "other"]).optional().default("cash"),
  reference: z.string().trim().max(120).optional().default(""),
  expenseDate: z.string().datetime().optional(),
  note: z.string().trim().max(500).optional().default(""),
});

export const updateExpenseSchema = createExpenseSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  "Provide at least one field to update"
);
