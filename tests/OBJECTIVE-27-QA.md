# Objective 27 — Analytics & Business Insights

**NOT RUN**. The lead records outcomes against a specific commit. Use synthetic data and an isolated PostgreSQL database. No external services, route optimizer, Gemini, Storage or real transfers are needed.

## Contract and calculation rules

`GET /api/admin/analytics` uses the existing ADMIN session, optional matching `X-Checkout-Account` and `Cache-Control: no-store`. Success returns `{success:true,data}`. Query keys are `from` and `to` together (YYYY-MM-DD), and optional `branchId` (UUID). The default is today and the preceding 29 days in Asia/Jakarta. Both dates are inclusive, up to 90 calendar days. Internally the end is exclusive at the following WIB midnight. No branch filter means all branches. Historical activity can include inactive branches. Branch names are current labels.

| Response field | Basis |
|---|---|
| `from`, `to`, `timezone`, `branch`, `generatedAt` | Applied scope and report timestamp. One RepeatableRead snapshot per request. |
| `orders` | Order creation date. Count every status. Completed means currently COMPLETED among those created during the period. Status and fulfillment counts use the same cohort. No history joins. |
| `payments` | PAID by Payment.verifiedAt, excluding CANCELLED and REJECTED orders. Sum Payment.amount including shipping. Average divides by the count of those paid orders, null when zero. Daily trend includes zero days. This measures verified payments only. Refunds, net revenue and profit are unavailable. |
| `products` | Same verified-payment cohort across eligible order statuses. Group by product ID. Use the latest eligible order's name snapshot and sum OrderItem.subtotal excluding shipping. Rank by units descending, subtotal descending, then product UUID ascending. Limit 5. |
| `branches` | Up to 10 branches with orders created or payments verified, ordered by verified amount, order volume and code. Separate aggregates prevent duplication. Global KPIs include branches outside the top 10. |
| `batches` | DeliveryBatch.createdAt controls inclusion even if rescheduled. Total and statuses include cancellations. Membership counts use Order.batchId once per order for non-cancelled batches. Sum separateEstimatedCost and estimatedCost once per non-cancelled batch. Savings = separate − combined. Percent = 100 × savings / separate, null when separate is zero. Preserve negatives. Missing either amount on any eligible batch returns INCOMPLETE_COSTS with null estimates. No eligible batches returns NO_BATCHES. These are recorded operational estimates, separate from customer fees. |
| `inventory` | Current active product × active branch pairs, independent of dates. Missing pair = unconfigured. Quantity zero = out. Quantity 1 through threshold inclusive = low. Return up to 5 lowest quantities. Inactive selected branch returns null. No history or forecasts. |

All monetary fields are decimal strings with two fractional digits. Status maps omit absent groups. Insights are derived in the UI from the same response. Operational links are separate from observations.

## Commands for the lead

Run from the repository root with the project dependencies and generated Prisma client already available.

```powershell
node --test server/src/modules/admin/analytics.test.js
node --test server/src/modules/admin/admin-overview.test.js server/src/modules/admin/admin-batches.test.js server/src/modules/admin/inventory.test.js
npm --prefix client run lint
npm --prefix client run build
```

Expect all assertions to pass, no lint errors and a successful build. These commands do not verify the live SQL aggregates.

## Controlled database comparison

Use a dedicated QA database with the existing schema and the fixture below. Have the lead supply `METRO_ANALYTICS_QA_URL` in the test process with read-only access to that fixture. Do not reuse the application database or put credentials in this file. The test performs only reads and skips if the variable is absent. A skip leaves database verification open.

```powershell
node --test server/src/modules/admin/analytics.postgres.test.js
```

Use exactly two active branches QA-A and QA-B, two active products X and Y, both thresholds 2. Set stock A/X = 2, A/Y = 0, B/X = 3. Leave B/Y unconfigured. Product X's current name must differ from both snapshots. Use valid synthetic customer, verifier and order references. Times below are December 2026 in WIB. Use a single item per order and zero shipping except where shown.

| Order | Branch | Created | Current status | Payment and verification | Item snapshot |
|---|---|---|---|---|---|
| 1 | A | 15 23:59 | COMPLETED | PAID 100.10 at 16 00:00 | 1 × X lama at 90.10 + 10 shipping |
| 2 | A | 16 00:00 | COMPLETED | PAID 200.20 at 17 09:00 | 2 × X baru at 90.10 + 20 shipping |
| 3 | A | 16 10:00 | PENDING | PENDING_PAYMENT 999.00 | 1 × Y at 999 |
| 4 | A | 16 11:00 | CANCELLED | PAID 990.00 at 16 12:00 | 1 × Y at 990 |
| 5 | A | 16 13:00 | REJECTED | REJECTED 980.00 | 1 × Y at 980 |
| 6 | A | 17 23:59:59.999 | CONFIRMED | PAID 970.00 at 18 00:00 | 1 × Y at 970 |
| 7 | B | 17 08:00 | COMPLETED | PAID 150.00 at 17 23:59:59.999 | 3 × Y at 50 |

Orders 1 and 2 use BATCH_DELIVERY and reference the same completed QA-A batch created on 17 December at 10:00, separate 30000, combined 21000. Use pickup for other orders. Order 4 deliberately models an inconsistent legacy record for exclusion testing. Do not attempt a paid cancellation through the application. Include a cancelled QA-B batch on 16 December with null costs, and a non-cancelled QA-B batch created at 18 December 00:00 with one null cost. No other activity on 16–19 December.

- Query 16–17 December. Expect 6 created, 2 completed, 3 paid, 450.30 verified, 150.10 average. Daily totals are 100.10 and 350.20. X and Y tie at 3 units, X ranks first at 270.30. Two batches, one eligible, two members, estimated savings 9000.00 (30%). Stock shows one low, one empty and one unconfigured.
- Select QA-A. Expect 5 created, 1 completed, 300.30 verified, X only, one batch and zero unconfigured pairs. Query 18 December for incomplete batch costs and 19 December for an empty period with unchanged stock.

## API and browser acceptance

1. Call the endpoint as a guest, CUSTOMER, ADMIN with another account header, then matching ADMIN. Expect 401, 403, 403, 200 with no-store. Inspect the response for absence of customer, address, phone, proof and order identifiers.
2. Request `?from=2026-01-01&to=2026-03-31` (90 days), then extend to 1 April. Expect 200 then 400. Invalid calendar dates, reversed dates, one missing date, duplicate keys, invalid UUIDs and unknown fields return 400. A valid unknown branch UUID returns 404.
3. Open `/admin/analytics`. Verify the default 30 WIB days, date range and branch label. Change drafts and apply. Under network throttling, apply another filter before the first response arrives. Only the final scope may render. Check skeletons, refresh, simulated network failure, retry and session change.
4. At 320, 360, 768 and 1440 px, verify sidebar navigation, filter controls, readable totals, no horizontal page overflow, keyboard access, tooltip values, daily breakdown, status counts and chart legend. Verify that an empty period shows zero totals, no average, and no unsupported sales insight. Check inactive branch stock and null cost messages.
5. Compare current stock with the active inventory view across the same branches. Open stock, order and batch links. Confirm analytics does not write anything. Revisit Overview and Batch Delivery. Today's order count should match Overview for the same scope. Overview uses verification time without the cancelled/rejected order exclusion and shows overlapping batch slots. Analytics uses batch creation time. Confirm existing candidate and cost previews still work.
