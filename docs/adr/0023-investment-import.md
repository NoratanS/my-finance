# 0023 — Review investment statements before changing holdings

Date: 2026-12-25 · Status: Rejected by the owner on 2026-12-30, code removed. Holdings are entered by hand.

**Context.** A statement can contain private information, ambiguous amounts or instructions addressed to a model. Import is optional and a request can incur a charge.

**Decision.** Rails sends one inline file to the OpenAI Responses API with storage off, a strict schema and no tools. The provider receives no existing portfolio or original filename. Ruby parses printed numbers, matches holdings inside the selected account and validates an unsaved draft. A matched row keeps the owner’s name and shows a different statement name as a hint. The owner can edit the proposal before confirming.

Holding writes to an existing account check the displayed currency under the account lock. A single edit sends only changed fields. Import and Update values also compare a version of each selected holding under its row lock. The version covers every stored field because a rename or a capital correction can leave the value unchanged. The previous value is for display. A mismatch rolls back the whole batch. Reloading an import keeps proposed valuations and replaces other details of changed holdings with their latest saved data before another explicit confirmation.

Read decimal conventions from unambiguous amounts on the same row first, then from the file if consistent. A single dot or comma before three digits needs review (`ambiguous_amount`) without that evidence. Never group a leading zero as thousands or round away fractional minor units. Accept validated straight and curly apostrophe groups. Rates use decimal percent with exact basis points, independently of money punctuation.

Flag every repeated printed ISIN or symbol before matching. Also check for different rows that lead to the same holding.

A short user lock reserves one attempt and one active slot in Postgres before the provider call. Failed calls count toward the daily limit. The day runs in UTC, so a user can’t reset it by changing their time zone. A PDF may hold ten pages, counted inside compressed object streams too. The slot expires after a minute if the process dies. Account deletion cascades to the counter.

**Consequences.** The web server may buffer a request in a temporary file. The application must never store or log the upload. `ImportFile` enforces the 3 MB limit. Keep production logging at info because Rails can include malformed JSON bodies at debug. The provider may retain data for abuse monitoring.
