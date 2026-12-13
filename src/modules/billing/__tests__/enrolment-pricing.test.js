import test from "node:test";
import assert from "node:assert/strict";
import {
  getEnrolmentPrice,
  ENROLMENT_PRICE_TIERS,
} from "../enrolment-pricing.js";

test("pricing tiers are contiguous and non-overlapping", () => {
  assert.equal(ENROLMENT_PRICE_TIERS[0].minStudents, 1);
  for (let index = 1; index < ENROLMENT_PRICE_TIERS.length; index += 1) {
    assert.equal(
      ENROLMENT_PRICE_TIERS[index].minStudents,
      ENROLMENT_PRICE_TIERS[index - 1].maxStudents + 1
    );
  }
  assert.equal(ENROLMENT_PRICE_TIERS.at(-1).maxStudents, 2000);
});

test("termly prices match the approved enrolment tiers", () => {
  const cases = [
    [1, 15000],
    [49, 15000],
    [50, 20000],
    [100, 20000],
    [101, 27000],
    [200, 27000],
    [201, 40000],
    [350, 40000],
    [351, 60000],
    [500, 60000],
    [501, 80000],
    [750, 80000],
    [751, 100000],
    [1000, 100000],
    [1001, 130000],
    [1500, 130000],
    [1501, 160000],
    [2000, 160000],
  ];

  for (const [studentCount, expectedAmount] of cases) {
    const quote = getEnrolmentPrice(studentCount, "termly");
    assert.equal(quote.supported, true);
    assert.equal(quote.amount, expectedAmount, `studentCount=${studentCount}`);
  }
});

test("monthly and annual amounts follow the approved formula", () => {
  const monthly = getEnrolmentPrice(50, "monthly");
  const annual = getEnrolmentPrice(50, "annually");

  assert.equal(monthly.amount, 6667);
  assert.equal(annual.amount, 54000);
  assert.equal(annual.annualDiscountPercent, 10);
});

test("invalid counts and unsupported billing cycles are rejected", () => {
  assert.equal(getEnrolmentPrice(0, "termly").supported, false);
  assert.equal(getEnrolmentPrice(-1, "monthly").supported, false);
  assert.equal(getEnrolmentPrice(50.5, "termly").supported, false);
  assert.equal(getEnrolmentPrice(50, "quarterly").supported, false);
});

test("more than 2,000 students requires custom pricing", () => {
  const quote = getEnrolmentPrice(2001, "annually");
  assert.equal(quote.supported, false);
  assert.equal(quote.customPricingRequired, true);
});
