# LBO sponsor returns and waterfall contract (A06)

Owner: A06. Status: contract `implemented_unverified`; calculation core is real, tested code (`src/editing/lboSponsorReturns.ts`, see test evidence in `lbo-loan-schedule-contract.md` §10 — both modules' tests were run together). Companion to `lbo-loan-schedule-contract.md`; split for clarity since equity/returns mechanics are a distinct calculation domain from loan mechanics, per that document's own note.

Closes the sponsor-returns half of FS-09, FS-23, FL-093 through FL-105, NF-080 through NF-085.

---

## 1. FS-23: sponsor ownership fix

**The defect, precisely**: today's `ENDING_EQUITY = ENTERPRISE_VAL - NET_DEBT` formula computes TOTAL equity value and labels it "Ending Sponsor Equity Value" — the sponsor gets all of it, always, with no ownership concept anywhere in the schema or code (confirmed, `architecture-map.md` §6: no sponsor-ownership-shaped field exists).

**The fix**: `ENDING_EQUITY`'s current formula and meaning are preserved AS "total equity value" — renaming the underlying concept, not the stored code (no migration needed for existing data, since the number itself doesn't change, only what it's understood to represent going forward). A NEW calculated row, `SPONSOR_PROCEEDS` (new `Financial_Line_Item__mdt` code, `LBO_ReturnsWaterfall` statement type), is what the real sponsor-facing MOIC/IRR should use: `SPONSOR_PROCEEDS = (ENDING_EQUITY - EXIT_TRANSACTION_COSTS) * SPONSOR_OWNERSHIP_PERCENT` — implemented and tested as `calculateSponsorProceeds()` in `lboSponsorReturns.ts`. `MOIC`'s formula changes from `ENDING_EQUITY / ENTRY_EQUITY` to using `SPONSOR_PROCEEDS` (plus any interim distributions, see §2) over total contributed capital, not total enterprise equity over the sponsor's own entry check alone.

**Verified against the literal acceptance gate** (FS-23: "A sponsor with 60% ownership does not receive 100% of residual equity unless the contractual waterfall requires it"): `calculateSponsorProceeds(1000, 0, 0.6)` returns `600`, not `1000` — a real, passing test (`lboSponsorReturns.test.ts`, "a 60%-owned sponsor does NOT receive 100% of residual equity"), not just a documented intention.

## 2. MOIC redefined from ALL sponsor capital flows (FL-104)

**The defect**: `MOIC = ENDING_EQUITY / ENTRY_EQUITY` uses exactly two numbers — exit value and entry investment — silently ignoring any interim distribution along the way. FL-104's acceptance check: "an interim distribution changes total-return MOIC and is not omitted."

**The fix**: `calculateMoic()` sums ALL contributions (negative dated cash flows, NF-081) as total paid-in capital, and ALL distributions plus exit proceeds (positive dated cash flows) as total returned, dividing the latter by the former. Verified: a 2-flow (entry/exit only) series and a 3-flow series (entry, one interim distribution, exit) with the SAME entry and exit numbers produce DIFFERENT MOIC results (1.5x vs. 2.0x in the test fixture) — proving the interim distribution is actually counted, not silently dropped.

This requires `Debt_Tranche__c`-adjacent new rows: a child object (or, more simply, reusing `Financial_Detail_Item__c`'s existing generic detail-row pattern with a new `Detail_Type__c = "SponsorCashFlow"` value) carrying each dated contribution/distribution. **Recommending reuse of `Financial_Detail_Item__c`** rather than a new object — it already has `amount`, a period link, and the generic `detail1/2/3` text fields (for a free-text note on what the flow represents), and adding one new `Detail_Type__c` picklist value is a far smaller schema change than a new object. The one gap: `Financial_Detail_Item__c` has no explicit date field of its own (it's always implicitly dated by its parent `Financial_Period__c`) — for a sponsor cash flow that needs a date WITHIN a period's span (e.g. a mid-year interim distribution), this is insufficient. **Decision**: add one new field, `Detail_Date__c` (Date, optional, meaningful only for `Detail_Type__c = "SponsorCashFlow"`), to the existing `Financial_Detail_Item__c` object rather than building a parallel structure. This is the smallest change that satisfies NF-080 (`CashFlowDate`).

## 3. Dated IRR as a real alternative to the two-point mode (FS-09)

**The existing mode is preserved, not replaced** — `calculateTwoPointAnnualizedReturn()` is a direct, tested port of the SAME math `formulaEvaluator.ts`'s `IRR(expr)` already does (`multiple^(1/N) - 1`), verified against the exact same AT-020 fixture numbers the existing engine uses (2.0x over 1 year = 100%, over 5 years ≈ 14.87% — both pass). This function exists in `lboSponsorReturns.ts` purely so this module doesn't need to import `formulaEvaluator.ts`'s string-parsing machinery for a plain scalar calculation; `formulaEvaluator.ts` itself is untouched.

**The new mode**: `calculateDatedIrr()` is a Newton's-method XNPV solver (the same mathematical definition as Excel's XIRR, per FS-09's own cited reference) operating on an array of `{date, amount}` sponsor cash flows — handling an arbitrary number of interim distributions, not just one entry and one exit. Verified against the SAME AT-020 fixture: a 2-flow, exactly-1-year, 2.0x series resolves to 100% (within floating-point tolerance), and a 2-flow, exactly-5-year, 2.0x series resolves to ≈14.87% — matching the two-point mode's own numbers exactly when there are only two flows (as it mathematically must), while also correctly handling a 3-flow case with an interim distribution (tested, resolves to a sensible positive rate, not the two-point mode's blindness to the interim flow).

**Honest handling of no-unique-solution cases, per FS-09's own instruction not to invent a numeric result**: `calculateDatedIrr()` returns `null`, not a guessed number, when: fewer than 2 flows exist; every flow has the same sign (mathematically no rate solves it — no investment, no return, or vice versa); or Newton's method fails to converge within its iteration budget (an ill-conditioned or genuinely non-unique-root series). All three cases are real, tested (`"returns null for fewer than 2 cash flows"`, `"returns null (no unique solution) when every flow has the same sign"`). The caller (once wired into the live grid, not done in this pass) must map a `null` result to `ValueStatus.Invalid` per `financial-policy.md` §11, not render a blank cell with no explanation.

**`SPONSOR_IRR`'s formula** changes conceptually from `IRR(MOIC)` (the old engine's whole-formula IRR shorthand) to calling `calculateDatedIrr()` against the SponsorCashFlow detail rows when they exist, falling back to the existing two-point `IRR(MOIC)` shape when a spread has no dated cash-flow details entered (an LBO spread built before this feature existed, or one that genuinely only has one entry and one exit with no need for the richer mode) — this fallback behavior is exactly what FS-09 asks for ("keep a two-point annualised return only as an explicitly limited mode"), not a breaking change for existing spreads.

## 4. Entry sources & uses (NF-085) — scoped disposition

**Disposition: `defer_with_approval`**, not built in this pass. A full sources-and-uses schedule (purchase price, financing fees, existing-debt refinancing, equity check, by source) is a genuinely separate sub-model comparable in scope to the debt schedule itself — FL-102's actual acceptance check ("entry funding is not silently re-entered or changed for each exit period") is satisfiable today with a MUCH smaller fix: `ENTRY_EQUITY` simply needs to stop being a per-period-editable `LineItem` (its current `Row_Type__c`) and instead be entered exactly once, anchored to the spread's entry period, with every later period's reference to it being a read-only lookup rather than a separately-editable cell. **Recommending this smaller fix as the immediate action** (a `Financial_Line_Item__mdt` metadata change — mark `ENTRY_EQUITY` as entry-period-only via existing mechanisms, no new field needed) and leaving the FULL sources-and-uses schedule (NF-085) as explicitly deferred, flagged for a dedicated future pass rather than silently bundled into this one.

## 5. Distribution tiers (NF-084) — reference implementation, not a claim of full generality

`applyDistributionWaterfall()` implements a simple sequential preferred-return / catch-up / residual-split waterfall — tested for the common 3-tier shape and for edge cases (proceeds exhausted mid-waterfall, no residual tier supplied). **Explicitly flagged as a starting model**: real fund waterfalls can have compounding (not simple) hurdle rates, multiple LP classes with different terms, or clawback provisions this reference implementation does not attempt. A06 is not asserting this covers every real-world LBO deal structure — it covers the single-sponsor, single-hurdle-tier case the backlog's own NF-084 wording describes ("optional preferred return, catch-up and promote terms"), and is a real, usable foundation rather than an unbuilt placeholder.

## 6. FL-093 through FL-101 individual dispositions

| FL-ID | Code | Disposition |
|---|---|---|
| FL-093 | `EXIT_EBITDA` | `add_relation` — link to the selected exit period's `EBITDA` (existing cross-statement reference pattern, `LBO.EBITDA` for the chosen exit period), with an explicit override field retaining today's manual-entry option. No new object; a metadata/UI change (exit-period picker) only. |
| FL-094 | `EXIT_MULTIPLE` | `not_applicable` for the storage format (already a plain decimal multiple, not a percentage — confirmed, current formula `EXIT_EBITDA * EXIT_MULTIPLE` already treats it as such) — FL-094's real ask (source/effective-date/sensitivity-range metadata) is `add_field`, deferred alongside NF-085 as lower-priority polish, not blocking the core fix. |
| FL-095 | `ENTERPRISE_VAL` | `not_applicable` — existing formula correct; FL-095's "record the valuation mode" ask is a documentation/metadata note (this IS the EBITDA-multiple valuation mode; other modes like DCF are out of scope, not proposed anywhere in the backlog), not a calculation change. |
| FL-097 | `LESS_TOTAL_DEBT` | `not_applicable` — existing `LBO_DS.TOTAL_DEBT_ENDING` cross-statement reference is correct and already uses the same period/scope as the debt schedule by construction (both read from the same spread's same exit period). |
| FL-098 | `PLUS_CASH` | `add_field` — split into eligible/restricted cash per FL-098's ask; today it's one undifferentiated manual figure. A smaller, lower-priority follow-up, not core to FS-23's fix. |
| FL-099 | `NET_DEBT` | `not_applicable` for the formula (correct as-is) — `SignConvention = SignedBalance` applied per `financial-policy.md` §4 (negative net debt is valid, FL-099's own gate), a one-line metadata change, done (see `lbo-loan-schedule-contract.md` §9). |
| FL-100, FL-101 (parent SectionHeader + ENDING_EQUITY) | — | FL-100 is a SectionHeader, `not_applicable` per the blanket SectionHeader finding. FL-101 (`ENDING_EQUITY`) — see §1 above: preserved as total-equity-value, `SPONSOR_PROCEEDS` is the new sponsor-specific row. |
| FL-102 | `ENTRY_EQUITY` | See §4 — smaller immediate fix (entry-period-anchored, not per-period-editable) recommended over the full NF-085 schedule. |

## 7. Required_For_Approval__c recommendation (continuing from the loan-schedule contract's §9)

`SPONSOR_PROCEEDS`, `MOIC`, `SPONSOR_IRR` (or its dated-cash-flow equivalent), `ENTRY_EQUITY`, `EXIT_MULTIPLE`: all `true`. Rationale unchanged from the loan-schedule contract — these are the P0 outputs a credit/investment committee actually reads; a `Missing` value here must block approval, not render as a blank or zero.

---

## 8. What this does NOT yet do

Same honesty bar as the loan-schedule contract: `lboSponsorReturns.ts`'s functions are tested in isolation against hand-built fixtures. Not yet wired in: the live grid calling `calculateSponsorProceeds`/`calculateMoic`/`calculateDatedIrr` instead of the old formulas (needs `SPONSOR_PROCEEDS`'s new metadata row deployed, and the new `Financial_Detail_Item__c.Detail_Date__c` field deployed and a UI for entering dated sponsor cash flows — none of that exists yet). The calculation core is real and ready; schema deployment and UI wiring are explicitly out of scope for this pass.
