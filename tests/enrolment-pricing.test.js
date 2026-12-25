import test from "node:test";
import assert from "node:assert/strict";
import {
  BILLING_CYCLES,
  ENROLMENT_PRICE_TIERS,
  getEnrolmentPrice,
} from "../src/modules/billing/enrolment-pricing.js";

test("defines contiguous enrolment tiers without gaps or overlaps", () => {
  assert.equal(ENROLMENT_PRICE_TIERS[0].minStudents, 1);
  for (let index = 1; index < ENROLMENT_PRICE_TIERS.length; index += 1) {
    assert.equal(
      ENROLMENT_PRICE_TIERS[index].minStudents,
      ENROLMENT_PRICE_TIERS[index - 1].maxStudents + 1
    );
  }
});

test("returns approved termly prices at each tier boundary", () => {
  const expected = [
    [1, 15000], [49, 15000],
    [50, 20000], [100, 20000],
    [101, 27000], [200, 27000],
    [201, 40000], [350, 40000],
    [351, 60000], [500, 60000],
    [501, 80000], [750, 80000],
    [751, 100000], [1000, 100000],
    [1001, 130000], [1500, 130000],
    [1501, 160000], [2000, 160000],
  ];

  for (const [studentCount, amount] of expected) {
    const quote = getEnrolmentPrice(studentCount, "termly");
    assert.equal(quote.supported, true);
    assert.equal(quote.amount, amount, `student count ${studentCount}`);
  }
});

test("calculates monthly and annual prices using the approved formulas", () => {
  const counts = [1, 50, 101, 201, 351, 501, 751, 1001, 1501];
  for (const count of counts) {
    const termly = getEnrolmentPrice(count, "termly");
    const monthly = getEnrolmentPrice(count, "monthly");
    const annually = getEnrolmentPrice(count, "annually");

    assert.equal(monthly.amount, Math.ceil(termly.amount / 3));
    assert.equal(annually.amount, Math.round(termly.amount * 3 * 0.9));
    assert.equal(annually.annualDiscountPercent, 10);
  }
});

test("rejects invalid counts, unsupported cycles and custom-pricing counts", () => {
  for (const count of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(getEnrolmentPrice(count, "termly").supported, false);
  }
  assert.equal(getEnrolmentPrice(100, "quarterly").supported, false);
  assert.equal(getEnrolmentPrice(2001, "termly").customPricingRequired, true);
  assert.deepEqual(BILLING_CYCLES, ["monthly", "termly", "annually"]);
});

test("full-session price for 475 students is three terms less 10 percent", () => {
  const term = getEnrolmentPrice(475, "termly");
  const session = getEnrolmentPrice(475, "annually");

  assert.equal(term.amount, 60000);
  assert.equal(session.amount, 162000);
  assert.equal(session.annualDiscountPercent, 10);
});
