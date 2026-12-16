# Objective 20 — Admin Inventory QA

Use a local application connected to an isolated disposable UTF-8 PostgreSQL database with project migrations. Use separate synthetic ADMIN and CUSTOMER sessions and unique QA SKUs. The lead runs all commands. Discard the disposable database after QA. Retain audit history and never reset or overwrite shared inventory as cleanup.

## Inventory API contract

The following paths are relative to `/api/admin/inventory`. All require an ADMIN cookie session and return `Cache-Control: no-store`. If provided, `X-Checkout-Account` must match the session. Responses follow the shared `{success,data}` or `{success:false,message,errors?}` envelope. Invalid IDs, query values or unknown fields yield 400, a missing session 401, an unauthorized role/account 403, a missing resource 404, and a recognized temporary database error 503.

| GET path | Query | Successful data |
|---|---|---|
| `/` | `page`, `limit`, `search`, `categoryId`, `stockStatus`, `productStatus`, `branchPage` | `{branches,branchMeta,meta,summary,items}`. Active branches are paged independently, six at a time. |
| `/branches/:branchId` | Same product filters and paging, without `branchPage` | Same data shape without `branchMeta`. An inactive branch can be read by UUID. |
| `/branches/by-slug/:slug` | — | `{id}` for a unique active match using existing legacy slug rules. Missing or ambiguous matches return 404. |
| `/branches/:branchId/products/:productId` | — | `{branch,product,stock}`. Adds `stock.auditVersion`, the count of persisted movements for configured stock. Stock ID, quantity, update time and version are null for an unconfigured pair. |
| `/movements` | `page`, `limit`, `search`, `branchId`, `productId`, `movementType`, `from`, `to` | `{meta,items}` sorted by `createdAt DESC, id DESC`. Dates are YYYY-MM-DD, inclusive on the calendar, converted to `>= start` and `< midnight after end` in WIB. Includes inactive records. |

Pages default to 1 and are bounded by 10000. Product and movement limits default to 20 and are bounded by 50. Search accepts a trimmed literal substring of product name or SKU, up to 100 characters. Product status defaults to `active` and also accepts `inactive` and `all`. Product and branch sort use `name ASC, id ASC`. A status filter matches a product when at least one pair in scope has that status. A matching product still returns all its pairs in scope.

Product-list items are `{product,stocks}`. Product fields are ID, SKU, name, category `{id,name}`, imageUrl, isActive, lowStockThreshold. Stock fields are `{branchId,id,quantity,updatedAt,status}`. Branch fields are `{id,code,name,isActive}`. Missing stock is `NOT_CONFIGURED`, quantity zero is `OUT_OF_STOCK`, positive stock through the threshold is `LOW_STOCK`, and stock above the threshold is `IN_STOCK`.

Summary describes products matching the current filters before product pagination and all their pairs within the current branch scope. It returns `products,pairs,configured,unconfigured,outOfStock,lowStock,inStock,units`. Units is an exact decimal integer string counting only recorded stock. Cross-branch counts cover the current page of active branches. History items expose `id,movementType,quantityChange,stockBefore,stockAfter,reason,createdAt,product,branch,actorName,orderCode`. Related labels are current names. Null actor is shown as system/initial data. History omits contact details, proof fields, and checkout metadata.

## Read and UI scenarios

1. Prepare a synthetic branch and four active products with threshold 3. Ensure the first has no stock row and the other three have stock 0, 3 and 4. Open `/admin/inventory/<branch UUID>` and search their shared QA SKU prefix. Expect exactly four products and four pairs, one unconfigured, one out of stock, one low, one in stock, and 7 total units. Change the fourth product's threshold to zero through the separate catalog fixture and verify any positive quantity remains IN_STOCK. Confirm opening the missing pair leaves the DB row absent.
2. With those fixtures, choose **Kondisi stok → Stok menipis**. Expect HTTP 200 and only the product with 3 units. Use API `?limit=1&page=2&stockStatus=LOW_STOCK` and expect a successful empty page, `meta.total=1`, and unchanged summary. Type a new SKU and verify the browser makes one debounced search after typing stops and resets the product page. Test category selection, category page navigation, and **Reset Filter**.
3. With seven disposable active branches, open `/admin/inventory`. Expect six column branches, then one after **Cabang berikutnya**, with summaries scoped to each page. Test branch selection by UUID, an unambiguous active legacy slug, and a duplicated slug. The first two should display the intended branch and the duplicate should produce 404. Select a documented inactive branch by UUID and verify its stocks/history remain readable.
4. Open `/admin/inventory/movements`. Use fixture SALE rows immediately before and at 00:00 WIB on the selected date and another at the following midnight. Select **Penjualan** and equal start/end business dates. Only rows on the selected day appear. A one-unit sale from 4 shows before 4, change −1, after 3 and its persisted order code. Use branch and SKU filters and confirm pagination and signed values. No history rows change during a read.
5. Check 320 px and 360 px widths. Compare status badge labels, table scrolling, search and reset, keyboard navigation and modal focus. Sign out or switch accounts during a read. Expect old results to be discarded. Retry after interrupting an inventory GET. On the API, repeat valid reads unauthenticated and as CUSTOMER and expect 401 and 403 respectively.

## Manual mutation, migration and PostgreSQL test preparation

The approved additive migration `20261215000000_manual_stock_intent` adds nullable `stock_movements.manual_intent_hash` plus a CHECK restricting populated fingerprints to manual movements with no order reference. Existing rows keep NULL. Apply the migration and regenerate Prisma Client on the isolated database before verifying writes. The operation UUID uses the existing movement PK. Apply this migration before deploying the new server.

Write endpoint is `POST /api/admin/inventory/branches/:branchId/products/:productId/movements`. Supply ADMIN cookie, trusted Origin, matching `X-Checkout-Account` and JSON. Body contains `mutationKey` UUID, `operation`, `reason` trimmed to 1–500 characters, and `expected` as null or `{id,quantity,updatedAt,auditVersion}` copied from the pair GET. Supply only `quantity` for RESTOCK/REDUCTION (positive integer), or only `targetQuantity` for ADJUSTMENT (nonnegative integer), up to 2147483647. Example for an unconfigured pair, with a fresh UUID on each new fixture:

```json
{"operation":"RESTOCK","mutationKey":"44444444-4444-4444-8444-444444444444","quantity":5,"reason":"QA initial","expected":null}
```

HTTP 201 returns `data:{movement,replayed:false}`. An identical replay returns 200 with `replayed:true`. The actor-scoped `GET /api/admin/inventory/movements/:mutationKey` returns `data:{movement}` or 404. Movement includes ID, stock/branch/product IDs, type, signed delta, before/after, reason and timestamp. Replay compares a versioned fingerprint bound to actor, pair, operation, amount, reason and complete expected snapshot. It is checked before new-write preconditions. Stock and audit write together in Serializable isolation. The audit count catches intervening committed writes that restore an earlier quantity in the same timestamp tick. Confirmed terminal rejections can include `errors.outcome=REJECTED_NO_MOVEMENT`. Conflicts include `STOCK_CHANGED`, `STOCK_NOT_CONFIGURED`, `INSUFFICIENT_STOCK`, `INVENTORY_INACTIVE` and `MUTATION_KEY_MISMATCH`. Invalid amount/target permits 400. Unresolved outcomes retain the exact key. A recovery 404 or rejection of a later replay does not clear it.

In the browser, use **Atur Stok** or **Kelola Stok**, select the operation, fill quantity/target and reason, click **Tinjau Penyesuaian**, verify the preview, then **Simpan Penyesuaian**. After a success the list and summary reload. Check its history row. After a stale-stock alert click **Muat Stok Terbaru** and verify that the entered values remain available for review. To simulate response loss after commit, use a QA proxy. After reload, open **Periksa** for the unresolved pair and click **Periksa Hasil**. Ensure a 404 leaves the pair blocked. Inspect browser storage: only the UUID is stored under an account/pair-scoped key. The live tab can resend the original body with the same key while it remains in memory. After reload, escalate unresolved keys to the operator. Use localhost or HTTPS with Web Locks and writable local storage.

### Inventory UI refinement (20-F.1)

1. Prepare synthetic active product SKUs `QA-20-NONE` (no stock record), `QA-20-ZERO` (stock 0), and `QA-20-LOW` (stock 2, minimum 3) in an active demo branch. Open `/admin/inventory`. Find the product using its SKU and choose **Detail Stok**. Keep the same URL and search throughout the interaction. For the empty pair, verify an em dash, **Belum Diatur**, and **Atur Stok**. Click **Atur Stok**. The network panel should show a pair GET with the intended branch and product IDs and no GET per product during rendering.
2. Confirm **Atur Stok Awal** offers only initial replenishment. Enter `5` and reason `QA stok awal`. Click **Tinjau Penyesuaian**, verify the before state, +5 and after 5, then click **Simpan Penyesuaian**. Expect one 201, a refreshed summary in the same filter scope, one new row in **Riwayat Pergerakan Stok** at `/admin/inventory/movements`, with audit values 0/+5/5. Confirm keyboard focus returns to the initiating action on cancel, and to the page header when a successful refresh replaces the table rows.
3. Open **Stok per Cabang**, choose the fixture branch, then verify its UUID route and demo/active context. Check a different unconfigured pair shows **Atur Stok**. Search `QA-20-ZERO` and verify **0 unit**, **Stok Habis**, and **Kelola Stok**. Open the latter and verify all three configured-stock operations are offered. Filter to inactive products and visit an inactive branch by UUID. Each inactive row should explain its unavailable action.
4. From the overview header click **Kelola Stok**, search and select an active branch and product, then click **Buka Pengaturan Stok**. Repeat from a branch page. The latter should keep its branch. Verify the authoritative pair GET targets exactly that selection, and change the stock from a second admin session before submitting. Expect 409 and **Muat Stok Terbaru**. A fresh write requires a new review and confirmation.
5. In the overview, try category, stock condition and product status filters and confirm results reset to product page 1. Use more than six fixture branches and verify a positive stock value on the second branch page contributes only there. Check the four metric cards and the distinct product count beside **Persediaan Produk**. All-missing stock in a row shows an em dash. A configured zero in the current scope shows 0 even when other pairs in scope lack records.
6. Simulate an uncertain mutation with the QA proxy. Close and reopen via **Detail Stok**, switch to the same branch UUID route, and refresh. Confirm **Periksa Hasil** keeps the stored key, with fresh submit blocked after a recovery 404. Verify the same on the header picker. After recovery succeeds inspect the history row and verify one movement only.
7. At 320, 360, 768 and 1440 px, inspect the overview, detail rows, branch view, picker, modal, and history. Verify the inventory cards and controls stay within the viewport, history scrolls within its table, long product/branch names wrap, and long reasons open via **Baca alasan** with the keyboard. Check TAB, Escape, visible focus and modal confirmation. Verify inventory filters and branch context survive a successful adjustment.

Once writes are enabled, use separate fixtures per scenario and opt in only after independently verifying that the running API targets the disposable database. Use distinct UUIDs for distinct requests and keep the exact original request for replay. Take baseline reads for the affected pair, orders and movements. Use separate connections or simultaneous HTTP requests, with a QA barrier where reproducibility requires it.

| Case | Setup and action | Expected API and persisted result |
|---|---|---|
| Initial and existing RESTOCK | Atur Stok on an absent pair, quantity 5, reason `QA initial`. Then Kelola Stok, Tambah Stok 3 with the fresh snapshot. | Each fresh operation 201. Initial audit: 0, +5, 5, with one new pair. Second: 5, +3, 8, with the same pair. |
| REDUCTION/ADJUSTMENT | From 8 reduce 3, then adjust 5 to 9 and 9 to 2 using fresh snapshots and distinct reasons. | 201 each, audit triples 8/−3/5, 5/+4/9, 9/−7/2. Zero-change, blank reason and noninteger inputs fail. Reduction of 3 from 2 and overflow from 2147483647 fail without writes. |
| Protection against stale writes | Load two admin forms at stock 10. RESTOCK 4 and REDUCTION 3 simultaneously from the same snapshot and different UUIDs. | One wins. A stale or serialization conflict leaves final stock 14 or 7 and exactly one corresponding audit. Explicitly reload before a new intent. |
| Checkout competition | Start at stock 1. Prepare a CUSTOMER quote for one item. Race order creation with an ADMIN reduction of 1. | Exactly one consumes the unit. Stock ends 0 with one REDUCTION or SALE audit, no second deduction, and an order only if SALE won. |
| Initial pair race | Start with no stock. Send RESTOCK 5 and 7 with null expected stock and distinct keys concurrently. | One pair and one RESTOCK, final stock 5 or 7. Losing request sees a conflict. |
| Same-key race | From stock 4, send two identical RESTOCK 3 requests with one key. Then reuse that key with a changed reason, version token or actor. | Creation 201 and replay 200 in the normal case. One movement 4/+3/7. Changed intent gives 409. Actor-scoped recovery returns 404 for another admin and must never disclose the original movement. |
| Rollback | Install a QA-only trigger that rejects a StockMovement INSERT for a specified synthetic UUID. Submit RESTOCK from 4 to 7. Remove the trigger afterward. | A non-success response, balance still 4, zero movements with that key. Repeat with initial RESTOCK and verify that no BranchStock row survives. |
| Lifecycle competition | Race product or branch deactivation with RESTOCK, and retry against the now inactive entity using a fresh key. | A write may commit before deactivation in the serial order. A new mutation observing inactivity must reject; every surviving movement exactly matches its change. |
| Response loss | Drop the write response after commit in a QA proxy. Reload, check recovery using the original key, and verify one movement. Separately test GET recovery before the transaction finishes. | Confirmed movement clears unresolved metadata. A temporary 404 retains the key and blocks another change to that pair. Persist no reason or credentials in the browser journal. |

Check each successful row for the actual ADMIN actor, null orderId, exact reason, and `stock_before + quantity_change = stock_after`. Verify the public availability endpoint reflects committed stock and that product/order/payment records remain intact. For exact SQL and constraint behavior, use PostgreSQL. The Node tests use mocked Prisma delegates and do not establish rollback, concurrency or live SQL query correctness.

## Lead commands

Apply the approved migration only with an isolated database configured for Prisma. The Postman write folder requires `writeOptIn=DISPOSABLE_QA_ONLY`, a loopback `baseUrl`, matching `trustedOrigin`, `adminAccountId` from `/api/auth/me` and UUIDs for a synthetic, active, unconfigured pair. The initial RESTOCK request generates a new key. Replay and recovery use that same key. Read tests need no write opt-in. Use separate cookie sessions to verify cross-account recovery.

```text
cd server
npx --no-install prisma migrate deploy
npx --no-install prisma generate
cd ..
```

```text
node --test client/src/pages/admin/inventory-presentation.test.js server/src/modules/admin/inventory.test.js server/src/modules/admin/inventory-write.test.js server/src/modules/admin/catalog.test.js server/src/modules/orders/order.test.js
npm --prefix client run lint
npm --prefix client run build
```

Runtime, automated tests, ESLint, production build and PostgreSQL integration in this implementation session: NOT RUN.
