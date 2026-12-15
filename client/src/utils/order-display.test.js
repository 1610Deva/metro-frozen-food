import assert from "node:assert/strict";
import test from "node:test";
import { postLoginDestination } from "../lib/roles.js";
import { paymentLabel, receiptPaymentNotice } from "./order-display.js";
import { isCurrentCheckoutRequest } from "./checkout-quote-state.js";

test("receipt never infers settlement from a submitted payment method", () => {
  assert.match(paymentLabel(null), /belum tersimpan/);
  for (const payment of [null, { method: "COD", status: "PENDING_PAYMENT" },
    { method: "BANK_TRANSFER", status: "AWAITING_VERIFICATION" }, { status: "REJECTED" }]) {
    assert.equal(receiptPaymentNotice(payment), "Dokumen ini bukan bukti pelunasan.");
  }
  assert.equal(receiptPaymentNotice({ status: "PAID" }), "Pembayaran terverifikasi.");
  assert.match(paymentLabel({ method: "COD", status: "PENDING_PAYMENT" }), /Bayar di Tempat.*Menunggu pembayaran/);
  assert.match(paymentLabel({ method: "BANK_TRANSFER", status: "AWAITING_VERIFICATION" }), /Transfer Bank.*Menunggu verifikasi/);
});

test("internal order destinations and stale account guards", () => {
  const id = "69c6acf8-e6db-4a7a-9ae8-15bf8fbdbeab";
  for (const pathname of ["/orders", "/orders/" + id, "/orders/" + id + "/payment", "/orders/" + id + "/confirmation"]) {
    assert.equal(postLoginDestination("CUSTOMER", { pathname }), pathname);
    assert.equal(postLoginDestination("ADMIN", { pathname }), "/admin");
  }
  assert.equal(postLoginDestination("CUSTOMER", { pathname: "//localhost/orders" }), "/");
  const request = { sessionKey: "old", controller: new AbortController() };
  assert.equal(isCurrentCheckoutRequest(request, request, key => key === "new"), false);
  request.controller.abort();
  assert.equal(isCurrentCheckoutRequest(request, request, () => true), false);
});
