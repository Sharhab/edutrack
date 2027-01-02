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
      // Match billingGuard: active records plus legacy records whose
      // status field is missing/null all count toward the group total.
      const activeStudentCount = await Student.countDocuments({
        schoolId: branch._id,
        $or: [
          { status: "active" },
          { status: { $exists: false } },
          { status: null },
        ],
      });
      return {
        schoolId: branch._id,
        branchName: branch.name,
        activeStudentCount,
        usedDeclaredCount: false,
      };
    })
  );

  const totalStudents = branchBreakdown.reduce(
    (total, branch) => total + branch.activeStudentCount,
    0
  );
  // Empty branches are free to create and operate. Declared enrolment is
  // never charged; only actual active student records count toward billing.
  const quote = totalStudents > 0
    ? getEnrolmentPrice(totalStudents, billingCycle)
    : {
        supported: false,
        customPricingRequired: false,
        reason: "No active students have been enrolled yet. Group billing starts when the first active student is added.",
        studentCount: 0,
        billingCycle,
      };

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
    billingRequired: totalStudents > 0,
    note: totalStudents > 0
      ? "This is a live estimate only. It does not create an invoice, start a subscription, or charge a payment method."
      : "No payment is required until active students are enrolled in the group branches.",
  };
}
