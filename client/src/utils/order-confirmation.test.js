import assert from "node:assert/strict";
import test from "node:test";
import { postLoginDestination } from "../lib/roles.js";
import { isCurrentCheckoutRequest } from "./checkout-quote-state.js";
import { orderConfirmationPresentation } from "./order-confirmation.js";

test("confirmation distinguishes pending, completed, rejected and cancelled orders", () => {
  const present = (status) => orderConfirmationPresentation({ status, fulfillmentMethod: "SELF_PICKUP" });
  assert.equal(present("PENDING").statusLabel, "Menunggu Verifikasi");
  assert.match(present("PENDING").guidance, /Tunggu konfirmasi/);
  assert.equal(present("READY_FOR_PICKUP").statusLabel, "Siap Diambil");
  assert.equal(present("COMPLETED").guidance, null);
  assert.equal(present("CANCELLED").heading, "Pesanan Dibatalkan");
  assert.equal(present("REJECTED").heading, "Pesanan Ditolak");
  for (const status of ["CANCELLED", "REJECTED"]) {
    assert.equal(present(status).attention, true);
    assert.equal(present(status).guidance, null);
  }
});

test("batch assignment does not tell the customer the order has departed", () => {
  const present = status => orderConfirmationPresentation({ status, fulfillmentMethod: "BATCH_DELIVERY" });
  assert.match(present("WAITING_FOR_BATCH").statusLabel, /Menunggu/);
  assert.match(present("BATCH_ASSIGNED").statusLabel, /belum berangkat/);
  assert.match(present("OUT_FOR_DELIVERY").guidance, /sudah berangkat/);
  assert.equal(present("COMPLETED").guidance, null);
});

test("login return only accepts an internal confirmation path for a customer", () => {
  const pathname = "/orders/69c6acf8-e6db-4a7a-9ae8-15bf8fbdbeab/confirmation";
  assert.equal(postLoginDestination("CUSTOMER", { pathname }), pathname);
  assert.equal(postLoginDestination("ADMIN", { pathname }), "/admin");
  const payment = pathname.replace("/confirmation", "/payment");
  assert.equal(postLoginDestination("CUSTOMER", { pathname: payment }), payment);
  assert.equal(postLoginDestination("ADMIN", { pathname: payment }), "/admin");
  assert.equal(postLoginDestination("CUSTOMER", { pathname: payment + "//external.invalid" }), "/");
  for (const path of ["https://example.invalid" + pathname, "//example.invalid" + pathname,
    "/orders/invalid/confirmation", pathname + "/another-page"]) {
    assert.equal(postLoginDestination("CUSTOMER", { pathname: path }), "/");
  }
});

test("confirmation ignores a response from a replaced request, aborted route or previous account", () => {
  const request = { controller: new AbortController(), sessionKey: 1 };
  const replacement = { controller: new AbortController(), sessionKey: 2 };
  assert.equal(isCurrentCheckoutRequest(request, request, (key) => key === 1), true);
  assert.equal(isCurrentCheckoutRequest(request, request, (key) => key === 2), false);
  assert.equal(isCurrentCheckoutRequest(replacement, request, () => true), false);
  request.controller.abort();
  assert.equal(isCurrentCheckoutRequest(request, request, () => true), false);
});
