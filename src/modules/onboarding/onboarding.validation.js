import { z } from "zod";

const onboardingBillingCycle = z.enum([
  "monthly",
  "termly",
  "annually",
  // Keep legacy values accepted for older clients and existing records.
  "quarterly",
  "yearly",
]);

const studentCountField = z.coerce.number().int().min(1).optional();

/**
 * MAIN ONBOARDING
 */
export const onboardingSchema = z.object({
  schoolName: z.string().trim().min(2),
  slug: z.string().trim().min(2),
  adminFirstName: z.string().trim().min(2),
  adminLastName: z.string().trim().min(2),
  adminEmail: z.string().trim().toLowerCase().email(),
  adminPassword: z.string().min(6),
  confirmPassword: z.string().min(6),
  phone: z.string().optional().default(""),
  address: z.string().optional().default(""),
  domain: z.string().trim().toLowerCase().optional().transform((value) =>
    value && value.length > 0 ? value : undefined
  ),
  principalName: z.string().optional().default(""),
  themeColor: z.string().optional().default("#06b6d4"),
  studentCount: studentCountField,
  plan: z.enum(["starter", "growth", "premium"]),
  billingCycle: onboardingBillingCycle,
});

/**
 * PAYSTACK INITIALIZATION
 */
export const onboardingInitializeSchema = z.object({
  schoolName: z.string().trim().min(2),
  adminFirstName: z.string().trim().min(2),
  adminLastName: z.string().trim().min(2),
  adminEmail: z.string().trim().toLowerCase().email(),
  adminPassword: z.string().min(6),
  phone: z.string().optional().default(""),
  address: z.string().optional().default(""),
  domain: z.string().trim().toLowerCase().optional().transform((value) =>
    value && value.length > 0 ? value : undefined
  ),
  principalName: z.string().optional().default(""),
  themeColor: z.string().optional().default("#06b6d4"),
  studentCount: studentCountField,
  plan: z.enum(["starter", "growth", "premium"]),
  billingCycle: onboardingBillingCycle,
  // The backend calculates the charge from enrolment; this is retained
  // only for compatibility with older clients.
  amount: z.number().optional(),
  callbackUrl: z.string().optional(),
});
