/**
 * EduTrack enrolment-based subscription pricing.
 *
 * Prices are NGN. Termly is the canonical base price.
 * Monthly is one third of termly, rounded up to a whole naira.
 * Annual is three terms less 10%, rounded to a whole naira.
 *
 * Keep this module as the backend source of truth. Client apps may display
 * these values but must never calculate or submit an authoritative amount.
 */

export const BILLING_CYCLES = Object.freeze([
  "monthly",
  "termly",
  "annually",
]);

export const ENROLMENT_PRICE_TIERS = Object.freeze([
  { minStudents: 1, maxStudents: 49, termlyAmount: 15000 },
  { minStudents: 50, maxStudents: 100, termlyAmount: 20000 },
  { minStudents: 101, maxStudents: 200, termlyAmount: 27000 },
  { minStudents: 201, maxStudents: 350, termlyAmount: 40000 },
  { minStudents: 351, maxStudents: 500, termlyAmount: 60000 },
  { minStudents: 501, maxStudents: 750, termlyAmount: 80000 },
  { minStudents: 751, maxStudents: 1000, termlyAmount: 100000 },
  { minStudents: 1001, maxStudents: 1500, termlyAmount: 130000 },
  { minStudents: 1501, maxStudents: 2000, termlyAmount: 160000 },
]);

export function getEnrolmentPrice(studentCount, billingCycle) {
  const count = Number(studentCount);

  if (!Number.isSafeInteger(count) || count < 1) {
    return {
      supported: false,
      reason: "A valid student count greater than zero is required.",
      studentCount: count,
      billingCycle,
    };
  }

  if (!BILLING_CYCLES.includes(billingCycle)) {
    return {
      supported: false,
      reason: "Unsupported billing cycle.",
      studentCount: count,
      billingCycle,
    };
  }

  const tier = ENROLMENT_PRICE_TIERS.find(
    (item) => count >= item.minStudents && count <= item.maxStudents
  );

  if (!tier) {
    return {
      supported: false,
      customPricingRequired: true,
      reason: "Schools with more than 2,000 students require custom pricing.",
      studentCount: count,
      billingCycle,
    };
  }

  const amountByCycle = {
    monthly: Math.ceil(tier.termlyAmount / 3),
    termly: tier.termlyAmount,
    annually: Math.round(tier.termlyAmount * 3 * 0.9),
  };

  return {
    supported: true,
    studentCount: count,
    minStudents: tier.minStudents,
    maxStudents: tier.maxStudents,
    billingCycle,
    termlyBaseAmount: tier.termlyAmount,
    amount: amountByCycle[billingCycle],
    currency: "NGN",
    annualDiscountPercent: billingCycle === "annually" ? 10 : 0,
  };
}
