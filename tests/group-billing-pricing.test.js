import test from "node:test";
import assert from "node:assert/strict";
import { getEnrolmentPrice } from "../src/modules/billing/enrolment-pricing.js";

test("group billing uses the existing enrolment price tiers", () => {
  assert.equal(getEnrolmentPrice(50, "termly").amount, 20000);
  assert.equal(getEnrolmentPrice(150, "termly").amount, 27000);
  assert.equal(getEnrolmentPrice(300, "termly").amount, 40000);
  assert.equal(getEnrolmentPrice(450, "termly").amount, 60000);
});

test("group billing quote pricing supports monthly and annual cycles", () => {
  assert.equal(getEnrolmentPrice(50, "monthly").amount, 6667);
  assert.equal(getEnrolmentPrice(50, "annually").amount, 54000);
});

test("group enrolment above 2,000 requires custom pricing", () => {
  const quote = getEnrolmentPrice(2001, "termly");
  assert.equal(quote.supported, false);
  assert.equal(quote.customPricingRequired, true);
});

test("zero enrolment does not produce a billable quote", () => {
  assert.equal(getEnrolmentPrice(0, "termly").supported, false);
});
