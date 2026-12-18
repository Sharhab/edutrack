import { School } from "../schools/school.model.js";
import { Student } from "../students/student.model.js";
import { getEnrolmentPrice } from "../billing/enrolment-pricing.js";
import { ApiError } from "../../utils/apiError.js";

export async function getGroupBillingQuote(groupId, billingCycle) {
  if (!["monthly", "termly", "annually"].includes(billingCycle)) {
    throw new ApiError(400, "Unsupported group billing cycle.");
  }

  const branches = await School.find({ groupId, isActive: true })
    .select("_id name declaredStudentCount")
    .sort({ name: 1 })
    .lean();

  if (!branches.length) {
    throw new ApiError(400, "Add at least one branch before requesting group billing.");
  }

  const branchBreakdown = await Promise.all(
    branches.map(async (branch) => {
      const [recordCount, activeStudentCount] = await Promise.all([
        Student.countDocuments({ schoolId: branch._id }),
        Student.countDocuments({ schoolId: branch._id, status: "active" }),
      ]);
      const usedDeclaredCount = recordCount === 0;
      return {
        schoolId: branch._id,
        branchName: branch.name,
        activeStudentCount: usedDeclaredCount
          ? Number(branch.declaredStudentCount || 0)
          : activeStudentCount,
        usedDeclaredCount,
      };
    })
  );

  const totalStudents = branchBreakdown.reduce(
    (total, branch) => total + branch.activeStudentCount,
    0
  );
  const quote = getEnrolmentPrice(totalStudents, billingCycle);

  return {
    groupId: String(groupId),
    billingCycle,
    currency: "NGN",
    totalStudents,
    amount: quote.supported ? quote.amount : null,
    supported: quote.supported,
    customPricingRequired: Boolean(quote.customPricingRequired),
    reason: quote.reason || null,
    branchBreakdown,
    pricing: quote.supported
      ? {
          minStudents: quote.minStudents,
          maxStudents: quote.maxStudents,
          termlyBaseAmount: quote.termlyBaseAmount,
          annualDiscountPercent: quote.annualDiscountPercent,
        }
      : null,
    note: "This is a live estimate only. It does not create an invoice, start a subscription, or charge a payment method.",
  };
}
