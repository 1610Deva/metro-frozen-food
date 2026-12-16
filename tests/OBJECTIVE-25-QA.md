# Objective 25 — Persistent AI Chat History

Use a QA deployment or isolated local database with the existing chat tables and two synthetic CUSTOMER accounts. Keep the separate ADMIN test account and use nonsensitive messages. Set the request header `X-Checkout-Account` to the authenticated account ID for API checks and use the configured storefront origin for writes. Never include cookies, keys, coordinates, or account IDs in evidence.

## Commands for the lead

```text
node --test server/src/modules/ai/chat.test.js server/src/modules/ai/branch-recommendation.test.js client/src/utils/branch-recommendation.test.js
npm --prefix client run lint
npm --prefix client run build
```

The Node chat tests mock Prisma and FastAPI. Use isolated PostgreSQL for real atomicity and concurrency evidence.

## Acceptance scenarios

| Scenario | Preconditions and actions | Expected |
|---|---|---|
| First exchange and REQ-15 | Sign in as CUSTOMER A. Open **Tanya Metro**, choose **Chat Baru**, and submit a synthetic question that uses Gemini on the configured QA service. Capture the successful Express response showing `used_llm: true` and an exchange identifier. Reload the page, open **Riwayat Percakapan**, and select that session. Capture the same question, reply and Gemini label after reload. | One owned session and two messages persist. The reload GET returns the original exchange identifier and reply. Mask account identifiers and unrelated history in evidence. |
| Continue and start fresh | In an owned conversation, establish a budget, then reload and send a follow-up referring to the previous budget. Inspect the FastAPI request using a safe QA stub if needed. Next choose **Chat Baru**, submit a different question and reopen the list. | FastAPI receives the last persisted structured budget context for continuation and empty context for the new conversation. Both conversations remain in the list. |
| Ownership and roles | Copy a synthetic session ID, its version and exchange ID from account A. Log out while a history request is delayed, then sign in as CUSTOMER B. GET the session and recovery endpoint as B, then POST a continuation targeting A. Repeat protected reads and writes as a guest and as ADMIN. | B sees only B's sessions. Cross-account lookup and continuation return 404. Guests receive 401 and ADMIN receives 403. A delayed response for A never populates B's dialog. |
| Invalid and stale input | Send a valid shaped POST with an untrusted Origin or mismatched binding, then send a body with a supplied `context` or `role`. Open the same conversation in two tabs, submit a turn from one, and send from the stale tab. | Authorization errors are 403, privileged fields return 400, and stale versions return 409. UI recovery loads the current conversation before allowing a revised send. |
| Upstream failure and fallback | Use a controlled FastAPI outage in QA and submit a new question. Then restore service and exercise a configured FAQ fallback with `used_llm: false`. | Outage creates no session or messages. A valid FAQ response persists as FAQ, with its non-Gemini label restored on reload. |
| Atomic rollback | On isolated PostgreSQL only, arrange a QA fault during assistant INSERT, allowing the user INSERT to run first. Send one new turn and one turn on an existing session with the fault active. Remove the fault afterward. | Both writes roll back together. A fresh session is absent, and the existing session retains its previous version and messages. Recovery for each uncommitted exchange returns 404. |
| Duplicate and lost response | Send the same POST twice concurrently with one UUID and identical body. Save both results and check PostgreSQL. Repeat with two different request IDs against the same existing version. In the browser, drop a response after commit and click **Periksa dan lanjutkan pengiriman**. | The same key persists one exchange. Any transient concurrent failure resolves to the same exchange on recovery. Different keys against one version cannot both advance it. Browser recovery reloads saved history without duplicating the turn. Changing intent under the same key returns 409. |
| Pagination and existing features | Use QA data with over 20 sessions and a conversation with over 20 exchanges. Use **Muat lagi** and **Muat pesan lama**, then verify links, historical price notice, recipe, WhatsApp handoff and branch recommendations against known QA fixtures. | Session ordering is latest first and message pages are chronological within the feed. Historical recommendations display their original values with a notice. Product links, recipes, handoff and the independent branch recommendation continue to work. |

For **REQ-13**, capture a separate real request from the browser to Express and its confirmed Gemini result with `used_llm: true`. Mocked tests, FAQ fallback and a configured health response are insufficient for this evidence.

## API fixtures

- `POST /api/ai/chat` with JSON `{"requestId":"<unique UUID>","message":"Bisa bantu susun belanja?"}` starts a conversation on the first successful exchange.
- Add `sessionId` and `expectedVersion` from the saved exchange or current detail to continue. Optional `branch_id` or paired coordinates retain the existing FastAPI grounding inputs.
- `GET /api/ai/chat/sessions?page=1` lists up to 20 owned sessions per page. `GET /api/ai/chat/sessions/:id` loads up to 20 exchanges and returns `nextBefore` for use as the next request's `before` cursor.
- `GET /api/ai/chat/exchanges/:id` checks the client request UUID after an uncertain response. A 404 can still mean the original request is in flight. Reuse the same key and original revision when retrying the same intent.
