import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatMoney, priceLabel } from "@/lib/money";
import { formatPhone, normalizePhone } from "@/lib/phone";
import { whatsappLink } from "@/lib/whatsapp";

describe("money", () => {
  it("formats naira and dollars without decimals", () => {
    assert.equal(formatMoney(35000, "NGN"), "₦35,000");
    assert.equal(formatMoney(1500000, "NGN"), "₦1,500,000");
    assert.equal(formatMoney(120, "USD"), "$120");
  });

  it("labels free and 'from' prices", () => {
    assert.equal(priceLabel({ price: 0 }, "NGN"), "Free");
    assert.equal(priceLabel({ price: 150000, priceFrom: true }, "NGN"), "From ₦150,000");
    assert.equal(priceLabel({ price: 25000 }, "NGN"), "₦25,000");
  });
});

describe("phone numbers", () => {
  it("normalises the ways Nigerians type mobile numbers", () => {
    for (const input of ["08031234567", "0803 123 4567", "0803-123-4567", "8031234567", "2348031234567", "+234 803 123 4567", "002348031234567"]) {
      assert.equal(normalizePhone(input, "NG"), "+2348031234567", input);
    }
    assert.equal(normalizePhone("07061234567", "NG"), "+2347061234567");
    assert.equal(normalizePhone("09121234567", "NG"), "+2349121234567");
  });

  it("rejects numbers that can't receive WhatsApp or texts", () => {
    for (const input of ["", "12345", "0603 123 4567", "080312345", "080312345678", "call me", "+234 603 123 4567"]) {
      assert.equal(normalizePhone(input, "NG"), null, input);
    }
  });

  it("normalises US numbers", () => {
    assert.equal(normalizePhone("(202) 555-0147", "US"), "+12025550147");
    assert.equal(normalizePhone("1 202 555 0147", "US"), "+12025550147");
    assert.equal(normalizePhone("123 555 0147", "US"), null);
  });

  it("accepts international numbers typed with +", () => {
    assert.equal(normalizePhone("+44 7700 900123", "NG"), "+447700900123");
    assert.equal(normalizePhone("+1 202 555 0147", "NG"), "+12025550147");
  });

  it("formats numbers for display", () => {
    assert.equal(formatPhone("+2348031234567"), "+234 803 123 4567");
    assert.equal(formatPhone("+12025550147"), "+1 202 555 0147");
  });

  it("builds click-to-chat links", () => {
    assert.equal(whatsappLink("+2348031234567"), "https://wa.me/2348031234567");
    assert.equal(whatsappLink("+2348031234567", "Hi there"), "https://wa.me/2348031234567?text=Hi%20there");
  });
});
