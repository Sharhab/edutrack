import { Student } from "../students/student.model.js";
import { Parent } from "../parents/parent.model.js";

import { Invoice } from "../finance/models/invoice.model.js";
import { Payment } from "../finance/fees/fee-payment.model.js";

import { initializePaystackPayment } from "../finance/payments/paystack.service.js";
import { verifyPaystackPayment } from "../finance/payments/paystack.service.js";

import { StudentFee } from "../finance/fees/studentFee.model.js";
import { Receipt } from "../finance/models/receipt.model.js";
import { Ledger } from "../finance/models/ledger.model.js";

import { ApiError } from "../../utils/apiError.js";

/**
 * Confirm that a student is linked to the authenticated parent
 * within the active school. Do not rely on a client-supplied studentId.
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

/**
 * =====================================
 * GET PARENT CHILDREN
 * =====================================
 */
export async function getParentChildren(
  parentUserId,
  schoolId
) {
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
    .select("firstName lastName admissionNumber classId")
    .populate("classId", "name");
}

/**
 * =====================================
 * GET CHILD INVOICES
 * =====================================
 */
export async function getParentInvoices(
  studentId,
  parent
) {
  await assertParentOwnsStudent(parent, studentId);
  return Invoice.find({
    schoolId: parent.schoolId,
    studentId,
  }).sort({
    createdAt: -1,
  });
}

/**
 * =====================================
 * INIT PAYSTACK PAYMENT
 * =====================================
 */
export async function initializeParentPayment(
  payload,
  parent
) {
  const invoice =
    await Invoice.findOne({
      _id: payload.invoiceId,
      schoolId: parent.schoolId,
    });

  if (!invoice) {
    throw new ApiError(
      404,
      "Invoice not found"
    );
  }

  await assertParentOwnsStudent(parent, invoice.studentId);

  if (invoice.status === "paid") {
    throw new ApiError(
      400,
      "Invoice already paid"
    );
  }

  const paystack =
    await initializePaystackPayment({
      schoolId: parent.schoolId,

      email: parent.email,

      amount: invoice.amount,

      callbackUrl:
        payload.callbackUrl,

      metadata: {
        invoiceId:
          invoice._id.toString(),

        studentId:
          invoice.studentId.toString(),
      },
    });

  return {
    authorizationUrl:
      paystack.authorizationUrl,

    reference:
      paystack.reference,
  };
}

/**
 * =====================================
 * VERIFY PAYMENT
 * =====================================
 */
export async function verifyParentPayment(
  reference,
  parent
) {
  const verified =
    await verifyPaystackPayment(
      reference
    );

  if (
    verified.status !==
    "success"
  ) {
    throw new ApiError(
      400,
      "Payment verification failed"
    );
  }

  const metadata =
    verified.metadata || {};

  const invoice =
    await Invoice.findOne({
      _id:
        metadata.invoiceId,

      schoolId:
        parent.schoolId,
    });

  if (!invoice) {
    throw new ApiError(
      404,
      "Invoice not found"
    );
  }

  await assertParentOwnsStudent(parent, invoice.studentId);

  if (String(metadata.studentId || "") !== String(invoice.studentId)) {
    throw new ApiError(400, "Payment reference does not match this invoice");
  }

  /**
   * AVOID DUPLICATE
   */
  const existingPayment =
    await Payment.findOne({
      reference,
    });

  if (existingPayment) {
    return existingPayment;
  }

  /**
   * CREATE PAYMENT
   */
  const payment =
    await Payment.create({
      schoolId:
        parent.schoolId,

      studentId:
        invoice.studentId,

      feeStructureId:
        invoice.feeStructureId,

      invoiceId:
        invoice._id,

      amountPaid:
        invoice.amount,

      paymentMethod:
        "online",

      reference,

      status:
        "successful",
    });

  /**
   * UPDATE STUDENT FEE
   */
  const studentFee =
    await StudentFee.findOne({
      studentId:
        invoice.studentId,

      feeStructureId:
        invoice.feeStructureId,
    });

  if (studentFee) {
    studentFee.amountPaid +=
      invoice.amount;

    studentFee.balance =
      studentFee.amountExpected -
      studentFee.amountPaid;

    studentFee.status =
      studentFee.balance <= 0
        ? "paid"
        : "partial";

    await studentFee.save();
  }

  /**
   * UPDATE INVOICE
   */
  invoice.status = "paid";

  await invoice.save();

  /**
   * CREATE RECEIPT
   */
  const receipt =
    await Receipt.create({
      schoolId:
        parent.schoolId,

      paymentId:
        payment._id,

      studentId:
        invoice.studentId,

      amount:
        invoice.amount,

      receiptNumber: `RCT-${Date.now()}`,
    });

  /**
   * LEDGER ENTRY
   */
  await Ledger.create({
    schoolId:
      parent.schoolId,

    studentId:
      invoice.studentId,

    paymentId:
      payment._id,

    type: "credit",

    amount:
      invoice.amount,

    description:
      "Online payment received",
  });

  return {
    payment,
    receipt,
  };
}