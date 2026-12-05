import { randomUUID } from "node:crypto";

import { Student } from "../students/student.model.js";
import { Parent } from "../parents/parent.model.js";

import { Invoice } from "../finance/models/invoice.model.js";
import { StudentFee } from "../finance/fees/studentFee.model.js";
import { FeeStructure } from "../finance/models/feeStructure.model.js";
import { PaymentIntent } from "../finance/models/paymentIntent.model.js";

import {
  initializePaystackPayment,
  verifyPaystackPayment,
} from "../finance/payments/paystack.service.js";
import { processFeePayment } from "../finance/service/processFeePayment.service.js";

import { ApiError } from "../../utils/apiError.js";

const MONEY_TOLERANCE = 0.01;
const PARENT_PAYMENT_CALLBACK_URL = "edutrack://payment-return";

function roundMoney(value) {
  return Math.round(Number(value) * 100) / 100;
}

/**
 * Confirm that a student is linked to the authenticated parent
 * within the active school. Parent.studentIds is the canonical link.
 */
async function assertParentOwnsStudent(parent, studentId) {
  const linked = await Parent.exists({
    userId: parent._id,
    schoolId: parent.schoolId,
    studentIds: studentId,
  });

  if (!linked) {
    throw new ApiError(404, "Student not found");
  }
}

async function getInvoiceAndStudentFee(invoiceId, parent) {
  const invoice = await Invoice.findOne({
    _id: invoiceId,
    schoolId: parent.schoolId,
  });

  if (!invoice) {
    throw new ApiError(404, "Invoice not found");
  }

  await assertParentOwnsStudent(parent, invoice.studentId);

  const feeQuery = {
    schoolId: parent.schoolId,
    studentId: invoice.studentId,
    feePlanId: invoice.feeStructureId,
  };

  if (invoice.sessionId) feeQuery.sessionId = invoice.sessionId;
  if (invoice.termId) feeQuery.termId = invoice.termId;

  const studentFee = await StudentFee.findOne(feeQuery).sort({
    createdAt: -1,
  });

  if (!studentFee) {
    throw new ApiError(
      409,
      "The fee account linked to this invoice could not be found"
    );
  }

  return { invoice, studentFee };
}

function getAllowedPaymentAmount(studentFee, policy, requestedAmount) {
  const total = Number(studentFee.totalAmount);
  const paid = Number(studentFee.amountPaid || 0);

  if (
    !Number.isFinite(total) ||
    !Number.isFinite(paid) ||
    total < 0 ||
    paid < 0 ||
    paid > total + MONEY_TOLERANCE
  ) {
    throw new ApiError(409, "Student fee amounts are invalid");
  }

  const balance = roundMoney(Math.max(total - paid, 0));
  if (balance <= 0) {
    throw new ApiError(400, "There is no outstanding balance");
  }

  const mode = policy?.mode || "full_only";

  let amount;
  if (mode === "full_only") {
    amount = balance;
    if (
      requestedAmount !== undefined &&
      requestedAmount !== null &&
      requestedAmount !== "" &&
      Math.abs(Number(requestedAmount) - balance) > MONEY_TOLERANCE
    ) {
      throw new ApiError(400, "This fee requires full payment", { balance });
    }
  } else if (mode === "flexible_partial") {
    amount =
      requestedAmount === undefined ||
      requestedAmount === null ||
      requestedAmount === ""
        ? balance
        : Number(requestedAmount);

    const minimum = Number(policy.minimumPaymentAmount || 0);
    if (
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount > balance + MONEY_TOLERANCE
    ) {
      throw new ApiError(400, "Enter a valid amount not exceeding the balance");
    }
    if (
      minimum > 0 &&
      amount < minimum - MONEY_TOLERANCE &&
      amount < balance - MONEY_TOLERANCE
    ) {
      throw new ApiError(400, `The minimum payment is ${minimum}`);
    }
  } else if (mode === "fixed_installment") {
    const installment = Number(policy.installmentAmount);
    if (!Number.isFinite(installment) || installment <= 0) {
      throw new ApiError(400, "The school's installment policy is not configured correctly");
    }
    const required = Math.min(installment, balance);
    amount =
      requestedAmount === undefined ||
      requestedAmount === null ||
      requestedAmount === ""
        ? required
        : Number(requestedAmount);
    if (!Number.isFinite(amount) || Math.abs(amount - required) > MONEY_TOLERANCE) {
      throw new ApiError(400, "Payment must match the required installment amount");
    }
  } else {
    throw new ApiError(400, "Unsupported fee payment policy");
  }

  amount = roundMoney(amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount > balance + MONEY_TOLERANCE) {
    throw new ApiError(400, "Invalid payment amount");
  }

  return { amount, balance };
}

/**
 * GET PARENT CHILDREN
 */
export async function getParentChildren(parentUserId, schoolId) {
  const parent = await Parent.findOne({
    userId: parentUserId,
    schoolId,
  }).select("studentIds");

  if (!parent) {
    throw new ApiError(404, "Parent profile not found");
  }

  return Student.find({
    _id: { $in: parent.studentIds || [] },
    schoolId,
    status: "active",
  })
    .select("firstName middleName lastName admissionNumber classId")
    .populate("classId", "name");
}

/**
 * GET CHILD INVOICES
 */
export async function getParentInvoices(studentId, parent) {
  await assertParentOwnsStudent(parent, studentId);
  return Invoice.find({
    schoolId: parent.schoolId,
    studentId,
  }).sort({ createdAt: -1 });
}

/**
 * INITIALIZE A PARENT PAYMENT USING THE SHARED PAYMENT-INTENT FLOW.
 */
export async function initializeParentPayment(payload, parent) {
  if (!parent?.email) {
    throw new ApiError(400, "A valid parent email is required for online payment");
  }

  if (!payload?.invoiceId) {
    throw new ApiError(400, "Invoice ID is required");
  }

  const { invoice, studentFee } = await getInvoiceAndStudentFee(
    payload.invoiceId,
    parent
  );

  if (["paid", "cancelled"].includes(invoice.status)) {
    throw new ApiError(400, "This invoice is not payable");
  }

  const feePlan = await FeeStructure.findOne({
    _id: studentFee.feePlanId,
    schoolId: parent.schoolId,
  }).select("paymentPolicy");

  const policy = feePlan?.paymentPolicy || { mode: "full_only" };

  const { amount, balance } = getAllowedPaymentAmount(
    studentFee,
    policy,
    payload.amount
  );

  const reference = `EDU-${randomUUID().replace(/-/g, "").toUpperCase()}`;

  const paymentIntent = await PaymentIntent.create({
    schoolId: parent.schoolId,
    studentId: studentFee.studentId,
    studentFeeId: studentFee._id,
    feePlanId: studentFee.feePlanId || invoice.feeStructureId,
    reference,
    expectedAmount: amount,
    currency: "NGN",
    sessionId: studentFee.sessionId || null,
    termId: studentFee.termId || null,
    status: "initializing",
    expiresAt: new Date(Date.now() + 30 * 60 * 1000),
    metadata: {
      source: "parent-portal",
      invoiceId: String(invoice._id),
      session: studentFee.session || "",
      term: studentFee.term || "",
    },
  });

  try {
    const paystack = await initializePaystackPayment({
      schoolId: parent.schoolId,
      email: parent.email,
      amount,
      callbackUrl: PARENT_PAYMENT_CALLBACK_URL,
      reference,
      metadata: {
        schoolId: String(parent.schoolId),
        studentId: String(studentFee.studentId),
        studentFeeId: String(studentFee._id),
        paymentIntentId: String(paymentIntent._id),
        session: studentFee.session || "",
        term: studentFee.term || "",
      },
    });

    paymentIntent.status = "pending";
    await paymentIntent.save();

    return {
      authorizationUrl: paystack.authorizationUrl,
      reference: paystack.reference,
      amount,
      balance,
    };
  } catch (error) {
    // Leave an ambiguous initialization in "initializing"; a network
    // timeout alone does not prove Paystack rejected the transaction.
    throw error;
  }
}

/**
 * VERIFY AND POST A PARENT PAYMENT THROUGH THE SHARED ATOMIC PROCESSOR.
 */
export async function verifyParentPayment(reference, parent) {
  const normalizedReference = String(reference || "").trim();
  if (!normalizedReference) {
    throw new ApiError(400, "Payment reference is required");
  }

  const verified = await verifyPaystackPayment(
    normalizedReference,
    parent.schoolId
  );

  if (
    verified.status !== "success" ||
    verified.currency !== "NGN" ||
    String(verified.reference || "") !== normalizedReference
  ) {
    throw new ApiError(400, "Paystack has not confirmed this payment as successful in NGN");
  }

  const metadata = verified.metadata || {};
  if (
    String(metadata.schoolId || "") !== String(parent.schoolId) ||
    !metadata.studentId ||
    !metadata.studentFeeId ||
    !metadata.paymentIntentId
  ) {
    throw new ApiError(400, "Verified payment is missing valid payment-intent information");
  }

  await assertParentOwnsStudent(parent, metadata.studentId);

  const intent = await PaymentIntent.findOne({
    _id: metadata.paymentIntentId,
    schoolId: parent.schoolId,
    studentId: metadata.studentId,
    studentFeeId: metadata.studentFeeId,
    reference: normalizedReference,
  });

  if (!intent) {
    throw new ApiError(404, "Saved payment intent not found");
  }

  const invoiceId = intent.metadata?.invoiceId;
  if (!invoiceId) {
    throw new ApiError(409, "Payment intent is missing its invoice reference");
  }

  const invoice = await Invoice.findOne({
    _id: invoiceId,
    schoolId: parent.schoolId,
    studentId: metadata.studentId,
  });

  if (!invoice) {
    throw new ApiError(404, "Invoice not found for this payment");
  }

  const intentFee = await StudentFee.findOne({
    _id: intent.studentFeeId,
    schoolId: parent.schoolId,
    studentId: metadata.studentId,
  }).select("feePlanId sessionId termId");

  if (
    !intentFee ||
    String(invoice.feeStructureId) !== String(intentFee.feePlanId) ||
    (intentFee.sessionId
      ? String(invoice.sessionId || "") !== String(intentFee.sessionId)
      : Boolean(invoice.sessionId)) ||
    (intentFee.termId
      ? String(invoice.termId || "") !== String(intentFee.termId)
      : Boolean(invoice.termId))
  ) {
    throw new ApiError(409, "Invoice does not match the fee account saved for this payment");
  }

  if (
    verified.currency !== intent.currency ||
    Math.abs(Number(verified.amount) - Number(intent.expectedAmount)) > MONEY_TOLERANCE
  ) {
    throw new ApiError(409, "Verified amount or currency does not match the saved payment intent");
  }

  const result = await processFeePayment({
    schoolId: parent.schoolId,
    studentId: metadata.studentId,
    studentFeeId: metadata.studentFeeId,
    amountPaid: verified.amount,
    method: "paystack",
    reference: normalizedReference,
    metadata,
  });

  return {
    ...result,
    verification: {
      reference: verified.reference,
      amount: verified.amount,
      currency: verified.currency,
      paidAt: verified.paidAt,
      channel: verified.channel,
    },
  };
}
