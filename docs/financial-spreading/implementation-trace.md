# Implementation trace


Seeded from `update/financial-spreading-agent-pack/backlog/coverage.md` (410 source IDs). This is the live tracking table for the Financial Spreading development programme. Every row starts `not_started` until real implementation work changes it. A design disposition (for NF-* rows) is tracked separately in `candidate-field-decisions.md` and is not a substitute for a functional-test status here.


Statuses: `not_started`, `in_progress`, `implemented_unverified`, `verified`, `blocked`, `deferred_with_approval`.


| Source ID | Kind | Priority | Primary owner | Supporting | Status | Implementation files | Test IDs / evidence |
|---|---|---|---|---|---|---|---|
| FS-01 | finding | P0 | A07 | A10 | implemented_unverified |  | DSCR numerator fixed (real period debt service via new DEBT_SERVICE/CASH_INTEREST/SCHEDULED_PRINCIPAL fields, not BS.LT_DEBT). Lighter-weight than A06 Debt_Tranche__c, justified in contract SS1 |
| FS-02 | finding | P0 | A07 |  | implemented_unverified |  | CURRENT_RATIO denominator fixed: new CURRENT_LIABILITIES field (AP+ST_DEBT+accruals+tax) replaces AP-only proxy. Grammar confirmed correct by A03, this was a denominator-completeness fix not a parser fix |
| FS-03 | finding | P0 | A07 |  | implemented_unverified |  | EBITDA/EBIT/PROFIT_BEFORE_TAX/INCOME_TAX added as genuinely distinct rows; NET_INCOME formula extended |
| FS-04 | finding | P0 | A07 |  | implemented_unverified |  | CF_CAPEX fixed to use real CASH_CAPEX/ASSET_SALE_PROCEEDS fields instead of derived FIXED_ASSETS balance change |
| FS-05 | finding | P0 | A07 |  | implemented_unverified |  | CF_CHG_EQUITY fixed to separate EQUITY_CONTRIBUTIONS/DISTRIBUTIONS from retained-earnings movement |
| FS-06 | finding | P1 | A07 |  | blocked |  | Left BLOCKED, not falsely closed -- full cash/non-cash bridges (FX, acquisitions, leases, write-offs) is broader P1 scope than the P0 fixes delivered. No owner assigned yet |
| FS-07 | finding | P0 | A07 |  | implemented_unverified |  | CF_TIE_OUT_CHECK replaced with real BS_DIFFERENCE/CASH_DIFFERENCE calculated fields with scale-aware tolerance and explicit pass/fail, wired through A03 ValueStatus rules |
| FS-08 | finding | P0 | A03 |  | verified |  | RATIFIED, not changed: grammar confirmed correct via 2 new passing tests (formulaEvaluator.test.ts, AT-003 fixture + real CURRENT_RATIO formula shape, both =4). formula-engine-contract.md SS1. a+b+c/d=4 is INTENDED semantics -- CURRENT_RATIO formula itself correctly computes (CASH+AR+INVENTORY)/AP under this grammar; no migration needed. Full suite 621/621 passing (npx vitest run) |
| FS-09 | finding | P0 | A06 |  | implemented_unverified |  | IRR date-basis documented (two-point calendar-year mode, confirmed deliberate); SPONSOR_IRR left as-is, labeled limited mode per FS-09 own instruction, not replaced |
| FS-10 | finding | P0 | A10 |  | implemented_unverified |  | FIXED: CRE_DSCR/DEBT_YIELD/CAP_RATE no longer reference BS.LT_DEBT/BS.FIXED_ASSETS. New visible CRE_NOI_Statement fields PROPERTY_VALUE/SECURED_DEBT_BAL/PROPERTY_DEBT_SVC replace the hidden Business-only dependency. Verified by A00: 711/711 tests passing |
| FS-11 | finding | P0 | A03 |  | implemented_unverified |  | Scenario isolation already correct (no change needed, AT-012 passes by construction). Opening-balance (AT-013) and reorder-preview (AT-014) designs specified in period-model-contract.md SS3-4, NOT yet built -- new Is_Opening_Period__c field + reorder-diff UI both still to-do |
| FS-12 | finding | P1 | A04 |  | implemented_unverified | approval-lifecycle-contract.md; permission-model-contract.md; data-contracts-a04.md; new force-app metadata (see handovers/A04.md) | New Financial_Spread_Approval__c + Financial_Spread_Snapshot_Value__c objects (immutable snapshot). Source written, not deployed/tested |
| FS-13 | finding | P0 | A09 |  | implemented_unverified |  | Kept net-NOLV-less-excluded-costs route (smaller structural change). New Costs_Included_In_NOLV__c multi-select on Financial_Period__c lets each appraisal declare which costs its net rate already embeds |
| FS-14 | finding | P1 | A09 |  | implemented_unverified | financial-policy.md SS12; data-contracts.md (Statement_Type__c on Financial_Line_Value__c) | DEC-001 IMPLEMENTED: Statement_Type__c field source written (verified by A00) and backfillLineValueStatementType.apex migration script written (verified by A00, permanent disclosure confirmed present in script header). Neither deployed nor run -- requires separate deploy authority |
| FS-15 | finding | P1 | A03 |  | implemented_unverified |  | Prefixes BBC/NOLV/CCD specified (period-model-contract.md SS5) with scoping/cycle-safety argument; NOT added to STATEMENT_PREFIXES in code since zero current formulas need them. Explicit caution for A09 re: DEC-001 before any BBC<->NOLV cross-reference |
| FS-16 | finding | P0 | A11 |  | implemented_unverified | src/editing/constructionDrawdown.ts; Financial_Line_Item.CRE_CUMUL_DRAW.md-meta.xml; mockLineItemTemplates.ts | FOLLOW-UP FIX (2026-11-08, A00, not A11): the stale Formula__c is now cleared and replaced with a tested calculateCumulativeDrawPaid function summing Construction_Draw_Item__c.Draw_Paid__c by paid period. AT-030 gate reproduced and passing in a dedicated test. Deliberately NOT wired into the live grid -- zero GraphQL/repository path exists for Construction_Draw_Item__c yet; cell renders blank, not the old wrong number. See handovers/A11-followup-cumul-draw-fix.md. Status is implemented_unverified, not verified -- only A14 can certify that |
| FS-17 | finding | P0 | A11 |  | implemented_unverified |  | Reserve budget/use/paid separated; RES_TOTAL removed from TOTAL_COST. Retainage running balance (opening+withheld-released) scoped per cost code via new Retainage_Eligible_Base__c flag (hard costs default eligible, soft/reserves default not -- documented, overridable convention) |
| FS-18 | finding | P1 | A06 |  | implemented_unverified |  | New Debt_Tranche__c object (16 fields) + lboDebtSchedule.ts: 5-step non-circular calc order (interest on beginning balance -> mandatory amort -> FCF after debt service -> sweep by priority, capped at outstanding balance). Real tests added |
| FS-19 | finding | P1 | A06 |  | implemented_unverified |  | Mezzanine cash-pay interest added, distinct from PIK; TOTAL_CASH_INTEREST confirmed includes all cash-pay tranches, excludes PIK |
| FS-20 | finding | P1 | A09 |  | implemented_unverified |  | Gaps flagged, not fully closed: INV_ELIG ownership/location checks, FACILITY_LIMIT commitment/expiry detail, LC_LETTERS detail all remain open -- outside the 12-item NF scope given |
| FS-21 | finding | P1 | A08 |  | verified |  | DEC-004 RESOLVED (user, 2026-11-07): proportional by ownership share, matching what A08 already shipped as default -- no code change needed, decision now closed |
| FS-22 | finding | P1 | A10 |  | implemented_unverified |  | Traced real formula chain: VAC_CREDIT/CONCESS confirmed NOT double-deducting (always independent manual entries). New vacant-unit/annualization handling added; one narrower vacancy-modeling risk disclosed in cre-noi-contract.md for A02/A14 to confirm |
| FS-23 | finding | P1 | A06 |  | implemented_unverified |  | New SPONSOR_PROCEEDS row: (NetExitEquity-ExitCosts) x SponsorOwnership%. ENDING_EQUITY (total equity) left unchanged. Tested against literal 60%-ownership gate |
| FS-24 | finding | P1 | A04 | A15 | implemented_unverified | approval-lifecycle-contract.md; permission-model-contract.md; data-contracts-a04.md; new force-app metadata (see handovers/A04.md) | CORRECTED 2026-11-09: field-level permissions were missing entirely for Debt_Tranche__c/Construction_Draw_Item__c/Financial_Spread_Approval__c/Financial_Spread_Snapshot_Value__c across all 4 role permission sets (previously misdiagnosed as a platform propagation issue). Fixed, redeployed, verified: all 4 objects now show full field counts live (15/15, 18/18, 8/8, 7/7) and compile in Apex. See permission-model-contract.md correction section |
| FS-25 | finding | P1 | A04 |  | implemented_unverified | approval-lifecycle-contract.md; permission-model-contract.md; data-contracts-a04.md; new force-app metadata (see handovers/A04.md) | 5 new validation rules implement server-enforced approval lock (AT-040 target). DEC-002 blocks Finalized->Approved migration for existing records |
| FS-26 | finding | P1 | A05 |  | implemented_unverified | src/editing/financialLineValueRegistry.ts; src/editing/financialSaveCoordinator.ts; src/hooks/useAutosave.ts | Retry-idempotency guard + autosave crash fix shipped and tested (638/638 vitest, up from 621). Cross-user staleness (RecordVersion) fully specified in concurrency-contract.md but not yet wired -- needs LastModifiedDate threaded through GraphQL query/types first (not deployed) |
| FS-27 | finding | P0 | A02 | A03;A04;A05;A13 | implemented_unverified | financial-policy.md | Policy defined SS1-SS11; not yet implemented/tested |
| FS-28 | finding | P1 | A12 |  | implemented_unverified |  | Projection engine made genuinely scenario-aware (per-scenario assumptions map, no silent fallback); live grid broadcasts single record to all 4 scenarios until a real per-scenario field deploys. Never-sum-child-ratios rule specified against real SpreadConsolidationService.cls (exclude Is_Calculated__c codes from aggregation input) |
| FS-29 | finding | P1 | A14 |  | verified |  | A14 independently re-ran full suite cold: 742/742 passing, 59/59 files, 0 lint errors, clean build -- confirmed accurate and current |
| FS-30 | finding | P1 | A15 | A01 | implemented_unverified |  | FEATURES_AND_OBJECTS.md actually fixed (verified by A00: git diff shows 27 insertions/7 deletions). Stale ratio-gap claim removed, Asset-integration self-contradiction resolved, new SS12 summarizes all A01-A13 structural additions |
| FS-31 | finding | P2 | A13 |  | implemented_unverified | src/editing/explainValue.ts, src/components/financialSpreads/ExplainValuePanel.tsx, src/editing/formulaEvaluator.ts (2 exports added), vitest.config.ts (alias fix) | Import-staging write path, exception queue, controlled export, accessible save-states all SPECIFIED (not yet built -- depend on A04 approval-submission mutation existing first). "Explain this value" panel actually BUILT and tested: real component wired into the live grid showing formula + dependency chain |
| FS-32 | finding | P1 | A01 |  | in_progress |  | Schema inventory substantially complete: 16/16 SC rows resolved (15 confirmed_with_evidence, 1 conditional), 209/209 FL rows reconciled against deployed metadata (208 exact, 1 cosmetic diff) and mock template (209/209 exact) |
| FL-001 | field_review | P2 | A07 | A13 | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-002 | field_review | P1 | A07 | A02 | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-003 | field_review | P1 | A07 | A02 | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-004 | field_review | P1 | A07 |  | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-005 | field_review | P0 | A07 |  | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-006 | field_review | P1 | A07 |  | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-007 | field_review | P0 | A07 |  | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-008 | field_review | P2 | A07 | A13 | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-009 | field_review | P1 | A07 | A02 | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-010 | field_review | P1 | A07 |  | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-011 | field_review | P1 | A07 |  | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-012 | field_review | P0 | A07 | A10 | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-013 | field_review | P1 | A07 |  | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-014 | field_review | P2 | A07 | A13 | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-015 | field_review | P1 | A07 |  | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-016 | field_review | P0 | A07 |  | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-017 | field_review | P1 | A07 |  | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-018 | field_review | P0 | A07 |  | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-019 | field_review | P0 | A07 |  | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-020 | field_review | P2 | A07 | A13 | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-021 | field_review | P0 | A07 | A03 | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-022 | field_review | P1 | A07 |  | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-023 | field_review | P1 | A07 | A03 | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-024 | field_review | P1 | A07 | A03 | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-025 | field_review | P1 | A07 | A03 | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-026 | field_review | P1 | A07 |  | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-027 | field_review | P2 | A07 | A13 | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-028 | field_review | P0 | A07 |  | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-029 | field_review | P0 | A07 |  | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-030 | field_review | P2 | A07 | A13 | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-031 | field_review | P1 | A07 |  | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-032 | field_review | P0 | A07 |  | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-033 | field_review | P0 | A07 |  | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-034 | field_review | P2 | A07 | A13 | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-035 | field_review | P0 | A07 | A03 | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-036 | field_review | P0 | A07 |  | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-037 | field_review | P0 | A07 |  | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-038 | field_review | P0 | A07 |  | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-039 | field_review | P0 | A07 | A02;A03;A10 | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-040 | field_review | P0 | A07 | A02;A03;A10 | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-041 | field_review | P1 | A07 | A02;A03;A10 | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-042 | field_review | P0 | A07 | A02;A03;A10 | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-043 | field_review | P1 | A07 | A02;A03;A10 | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-044 | field_review | P0 | A07 | A02;A03;A10 | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-045 | field_review | P1 | A07 | A02;A03;A10 | implemented_unverified |  | See business-statements-contract.md section 7 disposition table |
| FL-046 | field_review | P2 | A08 | A13 | implemented_unverified |  | No change needed -- existing SectionHeader, already display-only per Row_Type__c convention |
| FL-047 | field_review | P1 | A08 | A02 | implemented_unverified |  | Ownership_Share__c/Valuation_Date__c added to Financial_Detail_Item__c (apply to HNW_Holding rows); ownershipAdjustedValue() tested |
| FL-048 | field_review | P1 | A08 |  | implemented_unverified |  | Encumbered_Amount__c added; netEquityForHolding()/eligibleLiquidityForHolding() implement gross/net distinction and double-deduction rule, tested |
| FL-049 | field_review | P1 | A08 |  | implemented_unverified |  | Liquidity_Adjustment_Percent__c added; eligibleLiquidityForHolding() floors at zero for fully-encumbered holdings, tested |
| FL-050 | field_review | P1 | A08 |  | implemented_unverified |  | PFS_TOTAL_ASSETS formula unchanged (correct as-is); no new omitted-asset-class work in this pass |
| FL-051 | field_review | P2 | A08 | A13 | implemented_unverified |  | No change needed -- existing SectionHeader, already display-only |
| FL-052 | field_review | P1 | A08 |  | implemented_unverified |  | Mortgage_Detail Detail_Type__c value + Outstanding_Balance__c/Maturity_Date__c/Secured_Property__c fields added. Balance-to-PFS_MORTGAGES reconciliation explicitly deferred, documented as a known gap in guarantor-cashflow-contract.md SS4 |
| FL-053 | field_review | P1 | A08 |  | implemented_unverified |  | Guarantee_Detail Detail_Type__c value + Guaranteed_Exposure__c field added for contingent obligations; direct debt still uses existing PFS_OTHER_LIAB unchanged |
| FL-054 | field_review | P1 | A08 |  | implemented_unverified |  | New PFS_CONTINGENT_EXPOSURE detail-aggregated line item; findDuplicateGuaranteedExposures() prevents double counting, tested |
| FL-055 | field_review | P1 | A08 |  | implemented_unverified |  | New PFS_ADJUSTED_NET_WORTH line item (additive, PFS_NET_WORTH unchanged); adjustedNetWorth() preserves negative values, tested |
| FL-056 | field_review | P2 | A06 | A13 | implemented_unverified |  | Confirmed already-satisfied: SectionHeader rows are display-only, non-editable, excluded from totals, with existing collapse (financialGridColumnBuilder.tsx:363 et al) -- zero new work needed. |
| FL-057 | field_review | P1 | A06 | A12 | implemented_unverified |  | See lbo-loan-schedule-contract.md SS8 -- scoped disposition (defer/merge/not_applicable per row), not full rebuild. |
| FL-058 | field_review | P2 | A06 | A13 | implemented_unverified |  | Confirmed already-satisfied: SectionHeader rows are display-only, non-editable, excluded from totals, with existing collapse (financialGridColumnBuilder.tsx:363 et al) -- zero new work needed. |
| FL-059 | field_review | P1 | A06 |  | implemented_unverified |  | See lbo-loan-schedule-contract.md SS8 -- scoped disposition (defer/merge/not_applicable per row), not full rebuild. |
| FL-060 | field_review | P2 | A06 | A13 | implemented_unverified |  | Confirmed already-satisfied: SectionHeader rows are display-only, non-editable, excluded from totals, with existing collapse (financialGridColumnBuilder.tsx:363 et al) -- zero new work needed. |
| FL-061 | field_review | P1 | A06 |  | implemented_unverified |  | See lbo-loan-schedule-contract.md SS8 -- scoped disposition (defer/merge/not_applicable per row), not full rebuild. |
| FL-062 | field_review | P1 | A06 | A02 | implemented_unverified |  | See lbo-loan-schedule-contract.md SS8 -- scoped disposition (defer/merge/not_applicable per row), not full rebuild. |
| FL-063 | field_review | P1 | A06 |  | implemented_unverified |  | See lbo-loan-schedule-contract.md SS8 -- scoped disposition (defer/merge/not_applicable per row), not full rebuild. |
| FL-064 | field_review | P1 | A06 |  | implemented_unverified |  | See lbo-loan-schedule-contract.md SS8 -- scoped disposition (defer/merge/not_applicable per row), not full rebuild. |
| FL-065 | field_review | P2 | A06 | A13 | implemented_unverified |  | Confirmed already-satisfied: SectionHeader rows are display-only, non-editable, excluded from totals, with existing collapse (financialGridColumnBuilder.tsx:363 et al) -- zero new work needed. |
| FL-066 | field_review | P1 | A06 | A03 | implemented_unverified |  | See lbo-loan-schedule-contract.md SS7 disposition table -- addressed by Debt_Tranche__c + the 5-step calc order. |
| FL-067 | field_review | P1 | A06 |  | implemented_unverified |  | See lbo-loan-schedule-contract.md SS7 disposition table -- addressed by Debt_Tranche__c + the 5-step calc order. |
| FL-068 | field_review | P1 | A06 |  | implemented_unverified |  | See lbo-loan-schedule-contract.md SS7 disposition table -- addressed by Debt_Tranche__c + the 5-step calc order. |
| FL-069 | field_review | P1 | A06 |  | implemented_unverified |  | See lbo-loan-schedule-contract.md SS7 disposition table -- addressed by Debt_Tranche__c + the 5-step calc order. |
| FL-070 | field_review | P2 | A06 | A13 | implemented_unverified |  | Confirmed already-satisfied: SectionHeader rows are display-only, non-editable, excluded from totals, with existing collapse (financialGridColumnBuilder.tsx:363 et al) -- zero new work needed. |
| FL-071 | field_review | P1 | A06 | A03 | implemented_unverified |  | See lbo-loan-schedule-contract.md SS7 disposition table -- addressed by Debt_Tranche__c + the 5-step calc order. |
| FL-072 | field_review | P1 | A06 |  | implemented_unverified |  | See lbo-loan-schedule-contract.md SS7 disposition table -- addressed by Debt_Tranche__c + the 5-step calc order. |
| FL-073 | field_review | P1 | A06 |  | implemented_unverified |  | See lbo-loan-schedule-contract.md SS7 disposition table -- addressed by Debt_Tranche__c + the 5-step calc order. |
| FL-074 | field_review | P1 | A06 |  | implemented_unverified |  | See lbo-loan-schedule-contract.md SS7 disposition table -- addressed by Debt_Tranche__c + the 5-step calc order. |
| FL-075 | field_review | P1 | A06 |  | implemented_unverified |  | See lbo-loan-schedule-contract.md SS7 disposition table -- addressed by Debt_Tranche__c + the 5-step calc order. |
| FL-076 | field_review | P2 | A06 | A13 | implemented_unverified |  | Confirmed already-satisfied: SectionHeader rows are display-only, non-editable, excluded from totals, with existing collapse (financialGridColumnBuilder.tsx:363 et al) -- zero new work needed. |
| FL-077 | field_review | P1 | A06 | A03 | implemented_unverified |  | See lbo-loan-schedule-contract.md SS7 disposition table -- addressed by Debt_Tranche__c + the 5-step calc order. |
| FL-078 | field_review | P1 | A06 |  | implemented_unverified |  | See lbo-loan-schedule-contract.md SS7 disposition table -- addressed by Debt_Tranche__c + the 5-step calc order. |
| FL-079 | field_review | P1 | A06 |  | implemented_unverified |  | See lbo-loan-schedule-contract.md SS7 disposition table -- addressed by Debt_Tranche__c + the 5-step calc order. |
| FL-080 | field_review | P1 | A06 |  | implemented_unverified |  | See lbo-loan-schedule-contract.md SS7 disposition table -- addressed by Debt_Tranche__c + the 5-step calc order. |
| FL-081 | field_review | P1 | A06 |  | implemented_unverified |  | See lbo-loan-schedule-contract.md SS7 disposition table -- addressed by Debt_Tranche__c + the 5-step calc order. |
| FL-082 | field_review | P2 | A06 | A13 | implemented_unverified |  | Confirmed already-satisfied: SectionHeader rows are display-only, non-editable, excluded from totals, with existing collapse (financialGridColumnBuilder.tsx:363 et al) -- zero new work needed. |
| FL-083 | field_review | P1 | A06 | A03 | implemented_unverified |  | See lbo-loan-schedule-contract.md SS7 disposition table -- addressed by Debt_Tranche__c + the 5-step calc order. |
| FL-084 | field_review | P1 | A06 |  | implemented_unverified |  | See lbo-loan-schedule-contract.md SS7 disposition table -- addressed by Debt_Tranche__c + the 5-step calc order. |
| FL-085 | field_review | P1 | A06 |  | implemented_unverified |  | See lbo-loan-schedule-contract.md SS7 disposition table -- addressed by Debt_Tranche__c + the 5-step calc order. |
| FL-086 | field_review | P1 | A06 |  | implemented_unverified |  | See lbo-loan-schedule-contract.md SS7 disposition table -- addressed by Debt_Tranche__c + the 5-step calc order. |
| FL-087 | field_review | P2 | A06 | A13 | implemented_unverified |  | Confirmed already-satisfied: SectionHeader rows are display-only, non-editable, excluded from totals, with existing collapse (financialGridColumnBuilder.tsx:363 et al) -- zero new work needed. |
| FL-088 | field_review | P1 | A06 |  | implemented_unverified |  | See lbo-loan-schedule-contract.md SS7 disposition table -- addressed by Debt_Tranche__c + the 5-step calc order. |
| FL-089 | field_review | P1 | A06 |  | implemented_unverified |  | See lbo-loan-schedule-contract.md SS7 disposition table -- addressed by Debt_Tranche__c + the 5-step calc order. |
| FL-090 | field_review | P1 | A06 |  | implemented_unverified |  | See lbo-loan-schedule-contract.md SS7 disposition table -- addressed by Debt_Tranche__c + the 5-step calc order. |
| FL-091 | field_review | P1 | A06 |  | implemented_unverified |  | See lbo-loan-schedule-contract.md SS7 disposition table -- addressed by Debt_Tranche__c + the 5-step calc order. |
| FL-092 | field_review | P2 | A06 | A13 | implemented_unverified |  | Confirmed already-satisfied: SectionHeader rows are display-only, non-editable, excluded from totals, with existing collapse (financialGridColumnBuilder.tsx:363 et al) -- zero new work needed. |
| FL-093 | field_review | P1 | A06 |  | implemented_unverified |  | See lbo-returns-contract.md SS6 disposition table. |
| FL-094 | field_review | P1 | A06 | A02 | implemented_unverified |  | See lbo-returns-contract.md SS6 disposition table. |
| FL-095 | field_review | P1 | A06 |  | implemented_unverified |  | See lbo-returns-contract.md SS6 disposition table. |
| FL-096 | field_review | P2 | A06 | A13 | implemented_unverified |  | Confirmed already-satisfied: SectionHeader rows are display-only, non-editable, excluded from totals, with existing collapse (financialGridColumnBuilder.tsx:363 et al) -- zero new work needed. |
| FL-097 | field_review | P1 | A06 |  | implemented_unverified |  | See lbo-returns-contract.md SS6 disposition table. |
| FL-098 | field_review | P1 | A06 |  | implemented_unverified |  | See lbo-returns-contract.md SS6 disposition table. |
| FL-099 | field_review | P1 | A06 | A02 | implemented_unverified |  | See lbo-returns-contract.md SS6 disposition table. |
| FL-100 | field_review | P2 | A06 | A13 | implemented_unverified |  | Confirmed already-satisfied: SectionHeader rows are display-only, non-editable, excluded from totals, with existing collapse (financialGridColumnBuilder.tsx:363 et al) -- zero new work needed. |
| FL-101 | field_review | P1 | A06 |  | implemented_unverified |  | See lbo-returns-contract.md SS6 disposition table. |
| FL-102 | field_review | P1 | A06 |  | implemented_unverified |  | See lbo-returns-contract.md SS6 disposition table. |
| FL-103 | field_review | P2 | A06 | A13 | implemented_unverified |  | Confirmed already-satisfied: SectionHeader rows are display-only, non-editable, excluded from totals, with existing collapse (financialGridColumnBuilder.tsx:363 et al) -- zero new work needed. |
| FL-104 | field_review | P1 | A06 |  | implemented_unverified |  | calculateMoic() tested: interim distribution changes result (1.5x without vs 2.0x with), FL-104 gate passes. Not yet wired to live grid. |
| FL-105 | field_review | P0 | A06 |  | implemented_unverified |  | calculateDatedIrr() tested against AT-020 fixture (1yr=100%, 5yr=~14.87%); honest null for no-unique-solution cases. Two-point mode preserved via calculateTwoPointAnnualizedReturn(). |
| FL-106 | field_review | P2 | A09 | A13 | implemented_unverified |  | Presentation-only (SectionHeader) -- A13/FS-31 scope, confirmed out of this contract |
| FL-107 | field_review | P1 | A09 |  | implemented_unverified |  | Addressed -- see abl-nolv-contract.md section 4 disposition table |
| FL-108 | field_review | P1 | A09 |  | implemented_unverified |  | Addressed -- see abl-nolv-contract.md section 4 disposition table |
| FL-109 | field_review | P1 | A09 |  | implemented_unverified |  | Addressed -- see abl-nolv-contract.md section 4 disposition table |
| FL-110 | field_review | P1 | A09 |  | implemented_unverified |  | Addressed -- see abl-nolv-contract.md section 4 disposition table |
| FL-111 | field_review | P1 | A09 |  | implemented_unverified |  | Addressed -- see abl-nolv-contract.md section 4 disposition table |
| FL-112 | field_review | P1 | A09 |  | implemented_unverified |  | Addressed -- see abl-nolv-contract.md section 4 disposition table |
| FL-113 | field_review | P1 | A09 |  | implemented_unverified |  | Addressed -- see abl-nolv-contract.md section 4 disposition table |
| FL-114 | field_review | P0 | A09 | A02 | implemented_unverified |  | Addressed -- see abl-nolv-contract.md section 4 disposition table |
| FL-115 | field_review | P1 | A09 |  | implemented_unverified |  | Already-satisfied once inputs above are fixed, or already correct by construction -- see abl-nolv-contract.md section 4 |
| FL-116 | field_review | P2 | A09 | A13 | implemented_unverified |  | Presentation-only (SectionHeader) -- A13/FS-31 scope, confirmed out of this contract |
| FL-117 | field_review | P1 | A09 |  | implemented_unverified |  | Addressed -- see abl-nolv-contract.md section 4 disposition table |
| FL-118 | field_review | P1 | A09 |  | implemented_unverified |  | Addressed -- see abl-nolv-contract.md section 4 disposition table |
| FL-119 | field_review | P1 | A09 |  | implemented_unverified |  | Addressed -- see abl-nolv-contract.md section 4 disposition table |
| FL-120 | field_review | P1 | A09 |  | implemented_unverified |  | Genuine open gap, not addressed this pass -- see abl-nolv-contract.md section 4 for specifics (ownership/location tests, commitment/LC detail) |
| FL-121 | field_review | P0 | A09 | A02 | implemented_unverified |  | Addressed -- see abl-nolv-contract.md section 4 disposition table |
| FL-122 | field_review | P1 | A09 | A02 | implemented_unverified |  | Already-satisfied once inputs above are fixed, or already correct by construction -- see abl-nolv-contract.md section 4 |
| FL-123 | field_review | P1 | A09 | A03 | implemented_unverified |  | Already-satisfied once inputs above are fixed, or already correct by construction -- see abl-nolv-contract.md section 4 |
| FL-124 | field_review | P2 | A09 | A13 | implemented_unverified |  | Presentation-only (SectionHeader) -- A13/FS-31 scope, confirmed out of this contract |
| FL-125 | field_review | P1 | A09 |  | implemented_unverified |  | Already-satisfied once inputs above are fixed, or already correct by construction -- see abl-nolv-contract.md section 4 |
| FL-126 | field_review | P1 | A09 |  | implemented_unverified |  | Genuine open gap, not addressed this pass -- see abl-nolv-contract.md section 4 for specifics (ownership/location tests, commitment/LC detail) |
| FL-127 | field_review | P1 | A09 |  | implemented_unverified |  | Already-satisfied once inputs above are fixed, or already correct by construction -- see abl-nolv-contract.md section 4 |
| FL-128 | field_review | P1 | A09 |  | implemented_unverified |  | Addressed -- see abl-nolv-contract.md section 4 disposition table |
| FL-129 | field_review | P1 | A09 |  | implemented_unverified |  | Genuine open gap, not addressed this pass -- see abl-nolv-contract.md section 4 for specifics (ownership/location tests, commitment/LC detail) |
| FL-130 | field_review | P1 | A09 |  | implemented_unverified |  | Addressed -- see abl-nolv-contract.md section 4 disposition table |
| FL-131 | field_review | P1 | A09 |  | implemented_unverified |  | Already-satisfied once inputs above are fixed, or already correct by construction -- see abl-nolv-contract.md section 4 |
| FL-132 | field_review | P1 | A09 | A04 | implemented_unverified |  | Addressed -- see abl-nolv-contract.md section 4 disposition table |
| FL-133 | field_review | P2 | A09 | A13 | implemented_unverified |  | Presentation-only (SectionHeader) -- A13/FS-31 scope, confirmed out of this contract |
| FL-134 | field_review | P1 | A09 |  | implemented_unverified |  | Addressed -- see abl-nolv-contract.md section 4 disposition table |
| FL-135 | field_review | P1 | A09 |  | implemented_unverified |  | Addressed -- see abl-nolv-contract.md section 4 disposition table |
| FL-136 | field_review | P1 | A09 |  | implemented_unverified |  | Addressed -- see abl-nolv-contract.md section 4 disposition table |
| FL-137 | field_review | P2 | A09 | A13 | implemented_unverified |  | Presentation-only (SectionHeader) -- A13/FS-31 scope, confirmed out of this contract |
| FL-138 | field_review | P1 | A09 | A02 | implemented_unverified |  | Addressed -- see abl-nolv-contract.md section 4 disposition table |
| FL-139 | field_review | P1 | A09 | A02 | implemented_unverified |  | Addressed -- see abl-nolv-contract.md section 4 disposition table |
| FL-140 | field_review | P1 | A09 | A02 | implemented_unverified |  | Addressed -- see abl-nolv-contract.md section 4 disposition table |
| FL-141 | field_review | P0 | A09 |  | implemented_unverified |  | Addressed -- see abl-nolv-contract.md section 4 disposition table |
| FL-142 | field_review | P0 | A09 |  | implemented_unverified |  | Addressed -- see abl-nolv-contract.md section 4 disposition table |
| FL-143 | field_review | P0 | A09 |  | implemented_unverified |  | Addressed -- see abl-nolv-contract.md section 4 disposition table |
| FL-144 | field_review | P2 | A09 | A13 | implemented_unverified |  | Presentation-only (SectionHeader) -- A13/FS-31 scope, confirmed out of this contract |
| FL-145 | field_review | P1 | A09 |  | implemented_unverified |  | Already-satisfied once inputs above are fixed, or already correct by construction -- see abl-nolv-contract.md section 4 |
| FL-146 | field_review | P1 | A09 |  | implemented_unverified |  | Already-satisfied once inputs above are fixed, or already correct by construction -- see abl-nolv-contract.md section 4 |
| FL-147 | field_review | P1 | A09 |  | implemented_unverified |  | Already-satisfied once inputs above are fixed, or already correct by construction -- see abl-nolv-contract.md section 4 |
| FL-148 | field_review | P1 | A09 |  | implemented_unverified |  | Already-satisfied once inputs above are fixed, or already correct by construction -- see abl-nolv-contract.md section 4 |
| FL-149 | field_review | P2 | A09 | A13 | implemented_unverified |  | Presentation-only (SectionHeader) -- A13/FS-31 scope, confirmed out of this contract |
| FL-150 | field_review | P0 | A09 | A02 | implemented_unverified |  | Addressed -- see abl-nolv-contract.md section 4 disposition table |
| FL-151 | field_review | P0 | A09 |  | implemented_unverified |  | Addressed -- see abl-nolv-contract.md section 4 disposition table |
| FL-152 | field_review | P0 | A09 |  | implemented_unverified |  | Addressed -- see abl-nolv-contract.md section 4 disposition table |
| FL-153 | field_review | P0 | A09 |  | implemented_unverified |  | Addressed -- see abl-nolv-contract.md section 4 disposition table |
| FL-154 | field_review | P0 | A09 |  | implemented_unverified |  | Addressed -- see abl-nolv-contract.md section 4 disposition table |
| FL-155 | field_review | P2 | A09 | A13 | implemented_unverified |  | Presentation-only (SectionHeader) -- A13/FS-31 scope, confirmed out of this contract |
| FL-156 | field_review | P0 | A09 |  | implemented_unverified |  | Already-satisfied once inputs above are fixed, or already correct by construction -- see abl-nolv-contract.md section 4 |
| FL-157 | field_review | P0 | A09 |  | implemented_unverified |  | Already-satisfied once inputs above are fixed, or already correct by construction -- see abl-nolv-contract.md section 4 |
| FL-158 | field_review | P0 | A09 |  | implemented_unverified |  | Already-satisfied once inputs above are fixed, or already correct by construction -- see abl-nolv-contract.md section 4 |
| FL-159 | field_review | P0 | A09 |  | implemented_unverified |  | Addressed -- see abl-nolv-contract.md section 4 disposition table |
| FL-160 | field_review | P2 | A09 | A13 | implemented_unverified |  | Presentation-only (SectionHeader) -- A13/FS-31 scope, confirmed out of this contract |
| FL-161 | field_review | P0 | A09 |  | implemented_unverified |  | Addressed -- see abl-nolv-contract.md section 4 disposition table |
| FL-162 | field_review | P2 | A10 | A13 | implemented_unverified |  | See cre-noi-contract.md section 5 disposition table |
| FL-163 | field_review | P1 | A10 |  | implemented_unverified |  | See cre-noi-contract.md section 5 disposition table |
| FL-164 | field_review | P1 | A10 |  | implemented_unverified |  | See cre-noi-contract.md section 5 disposition table |
| FL-165 | field_review | P1 | A10 |  | implemented_unverified |  | See cre-noi-contract.md section 5 disposition table |
| FL-166 | field_review | P1 | A10 | A02 | implemented_unverified |  | See cre-noi-contract.md section 5 disposition table |
| FL-167 | field_review | P1 | A10 |  | implemented_unverified |  | See cre-noi-contract.md section 5 disposition table |
| FL-168 | field_review | P1 | A10 |  | implemented_unverified |  | See cre-noi-contract.md section 5 disposition table |
| FL-169 | field_review | P1 | A10 |  | implemented_unverified |  | See cre-noi-contract.md section 5 disposition table |
| FL-170 | field_review | P2 | A10 | A13 | implemented_unverified |  | See cre-noi-contract.md section 5 disposition table |
| FL-171 | field_review | P1 | A10 |  | implemented_unverified |  | See cre-noi-contract.md section 5 disposition table |
| FL-172 | field_review | P1 | A10 |  | implemented_unverified |  | See cre-noi-contract.md section 5 disposition table |
| FL-173 | field_review | P1 | A10 |  | implemented_unverified |  | See cre-noi-contract.md section 5 disposition table |
| FL-174 | field_review | P1 | A10 |  | implemented_unverified |  | See cre-noi-contract.md section 5 disposition table |
| FL-175 | field_review | P1 | A10 | A02 | implemented_unverified |  | See cre-noi-contract.md section 5 disposition table |
| FL-176 | field_review | P1 | A10 |  | implemented_unverified |  | See cre-noi-contract.md section 5 disposition table |
| FL-177 | field_review | P1 | A10 |  | implemented_unverified |  | See cre-noi-contract.md section 5 disposition table |
| FL-178 | field_review | P1 | A10 | A07 | implemented_unverified |  | See cre-noi-contract.md section 5 disposition table |
| FL-179 | field_review | P2 | A10 | A13 | implemented_unverified |  | See cre-noi-contract.md section 5 disposition table |
| FL-180 | field_review | P1 | A10 |  | implemented_unverified |  | See cre-noi-contract.md section 5 disposition table |
| FL-181 | field_review | P1 | A10 |  | implemented_unverified |  | See cre-noi-contract.md section 5 disposition table |
| FL-182 | field_review | P1 | A10 |  | implemented_unverified |  | See cre-noi-contract.md section 5 disposition table |
| FL-183 | field_review | P1 | A10 |  | implemented_unverified |  | See cre-noi-contract.md section 5 disposition table |
| FL-184 | field_review | P1 | A10 |  | implemented_unverified |  | See cre-noi-contract.md section 5 disposition table |
| FL-185 | field_review | P1 | A10 | A07 | implemented_unverified |  | See cre-noi-contract.md section 5 disposition table |
| FL-186 | field_review | P2 | A11 | A13 | implemented_unverified |  | SectionHeader, not_applicable -- already display-only per existing Row_Type__c handling |
| FL-187 | field_review | P1 | A11 |  | implemented_unverified |  | add_relation -- HC_SITE becomes a Cost_Code__c value on Construction_Draw_Item__c |
| FL-188 | field_review | P1 | A11 |  | implemented_unverified |  | add_relation -- HC_CONC becomes a Cost_Code__c value on Construction_Draw_Item__c |
| FL-189 | field_review | P1 | A11 |  | implemented_unverified |  | add_relation -- HC_MASON becomes a Cost_Code__c value on Construction_Draw_Item__c |
| FL-190 | field_review | P1 | A11 |  | implemented_unverified |  | add_relation -- HC_MEP becomes a Cost_Code__c value on Construction_Draw_Item__c |
| FL-191 | field_review | P1 | A11 |  | implemented_unverified |  | add_relation -- HC_FIN becomes a Cost_Code__c value on Construction_Draw_Item__c |
| FL-192 | field_review | P1 | A11 |  | implemented_unverified |  | not_applicable -- HC_TOTAL formula unchanged |
| FL-193 | field_review | P2 | A11 | A13 | implemented_unverified |  | SectionHeader, not_applicable |
| FL-194 | field_review | P1 | A11 |  | implemented_unverified |  | add_relation -- SC_ARCH becomes a Cost_Code__c; Retainage_Eligible_Base__c defaults false |
| FL-195 | field_review | P1 | A11 |  | implemented_unverified |  | add_relation -- SC_PERMIT becomes a Cost_Code__c; Retainage_Eligible_Base__c defaults false |
| FL-196 | field_review | P1 | A11 |  | implemented_unverified |  | add_relation -- SC_LEGAL becomes a Cost_Code__c; Retainage_Eligible_Base__c defaults false |
| FL-197 | field_review | P1 | A11 |  | implemented_unverified |  | add_relation -- SC_DEV becomes a Cost_Code__c; Retainage_Eligible_Base__c defaults false |
| FL-198 | field_review | P1 | A11 |  | implemented_unverified |  | not_applicable -- SC_TOTAL formula unchanged |
| FL-199 | field_review | P2 | A11 | A13 | implemented_unverified |  | SectionHeader, not_applicable |
| FL-200 | field_review | P0 | A11 |  | implemented_unverified |  | add_relation -- RES_HARD becomes a Cost_Code__c; Reserve_Used__c tracks actual incurred spend |
| FL-201 | field_review | P0 | A11 |  | implemented_unverified |  | add_relation -- RES_SOFT becomes a Cost_Code__c; Reserve_Used__c tracks actual incurred spend |
| FL-202 | field_review | P0 | A11 |  | implemented_unverified |  | add_relation -- RES_INT becomes a Cost_Code__c; Reserve_Used__c tracks actual incurred spend |
| FL-203 | field_review | P0 | A11 |  | implemented_unverified |  | not_applicable -- RES_TOTAL formula unchanged; removed as input to TOTAL_COST (see FL-205) |
| FL-204 | field_review | P2 | A11 | A13 | implemented_unverified |  | SectionHeader, not_applicable |
| FL-205 | field_review | P0 | A11 |  | implemented_unverified |  | implemented_unverified -- TOTAL_COST formula changed to HC_TOTAL+SC_TOTAL, deployed as source (undeployed to org) |
| FL-206 | field_review | P0 | A11 | A02 | implemented_unverified |  | not_applicable -- RETAIN_RATE unchanged; now applied conditionally via Retainage_Eligible_Base__c |
| FL-207 | field_review | P0 | A11 |  | implemented_unverified |  | derive_only -- RETAIN_HOLD to become AggregationMethod=DetailSum once NF-005 (Aggregation_Method__c field) is deployed |
| FL-208 | field_review | P0 | A11 |  | implemented_unverified |  | derive_only -- NET_DRAW formula unchanged in form, inherits corrected TOTAL_COST/RETAIN_HOLD |
| FL-209 | field_review | P0 | A11 | A03 | implemented_unverified |  | derive_only -- CUMUL_DRAW to become AggregationMethod=DetailSum once NF-005 is deployed; core FS-16 fix |
| NF-001 | candidate_field | P1 | A02 | A01;A03 | implemented_unverified | financial-policy.md SS1; data-contracts.md (Unit__c) | DEC-A02-02 add_field |
| NF-002 | candidate_field | P1 | A02 | A01;A03 | implemented_unverified | financial-policy.md SS2; data-contracts.md (Scale__c) | DEC-A02-03 add_field |
| NF-003 | candidate_field | P1 | A02 | A01;A03 | implemented_unverified | financial-policy.md SS4; data-contracts.md (Sign_Convention__c) | DEC-A02-04 add_field |
| NF-004 | candidate_field | P1 | A02 | A01;A03 | implemented_unverified | financial-policy.md SS5; data-contracts.md (Applicable_Use_Cases__c) | DEC-A02-05 add_field, scoped to 7 KeyRatios rows only |
| NF-005 | candidate_field | P1 | A02 | A01;A03 | implemented_unverified | financial-policy.md SS6; data-contracts.md (Aggregation_Method__c) | DEC-A02-06 add_field, additive |
| NF-006 | candidate_field | P1 | A02 | A01;A03 | implemented_unverified | financial-policy.md SS7; data-contracts.md (Formula_Version__c) | DEC-A02-07 add_field + derive_only |
| NF-007 | candidate_field | P1 | A02 | A01;A03 | implemented_unverified | financial-policy.md SS8; data-contracts.md (Required_For_Approval__c) | DEC-A02-08 add_field, default false, no code set by A02 |
| NF-008 | candidate_field | P1 | A02 | A01;A03 | implemented_unverified | financial-policy.md SS9; data-contracts.md (Min/Max_Value__c) | DEC-A02-09 split disposition: add_field (range) + derive_only (denominator rules) |
| NF-009 | candidate_field | P1 | A02 | A01;A03 | implemented_unverified | financial-policy.md SS10; data-contracts.md (Calculation/Display_Precision__c) | DEC-A02-10 add_field, decomposed into 2 fields |
| NF-010 | candidate_field | P1 | A04 | A01;A02;A05 | implemented_unverified | approval-lifecycle-contract.md; permission-model-contract.md; data-contracts-a04.md; new force-app metadata (see handovers/A04.md) | Status__c extended additively to 6 values (Draft/In Review/Finalized-legacy/Approved/Superseded/Archived). DEC-002 blocks what happens to existing Finalized records |
| NF-011 | candidate_field | P1 | A04 | A01;A02;A05 | implemented_unverified | approval-lifecycle-contract.md; permission-model-contract.md; data-contracts-a04.md; new force-app metadata (see handovers/A04.md) | Analyst__c field added to Financial_Spread__c |
| NF-012 | candidate_field | P1 | A04 | A01;A02;A05 | implemented_unverified | approval-lifecycle-contract.md; permission-model-contract.md; data-contracts-a04.md; new force-app metadata (see handovers/A04.md) | Reviewer__c field added to Financial_Spread__c; Reviewer_Must_Differ_From_Analyst validation rule |
| NF-013 | candidate_field | P1 | A04 | A01;A02;A05 | implemented_unverified | approval-lifecycle-contract.md; permission-model-contract.md; data-contracts-a04.md; new force-app metadata (see handovers/A04.md) | New Financial_Spread_Approval__c object (Approver/Decision/Conditions/Override_Reason/Decision_Date/Engine_Version/Template_Version), Approval_Record_Immutable validation rule |
| NF-014 | candidate_field | P1 | A04 | A01;A02;A05 | implemented_unverified | approval-lifecycle-contract.md; permission-model-contract.md; data-contracts-a04.md; new force-app metadata (see handovers/A04.md) | Template_Version__c field added to Financial_Spread__c |
| NF-015 | candidate_field | P1 | A04 | A01;A02;A05 | implemented_unverified | approval-lifecycle-contract.md; permission-model-contract.md; data-contracts-a04.md; new force-app metadata (see handovers/A04.md) | Reporting_Currency__c field added to Financial_Spread__c |
| NF-016 | candidate_field | P1 | A04 | A01;A02;A05 | implemented_unverified | approval-lifecycle-contract.md; permission-model-contract.md; data-contracts-a04.md; new force-app metadata (see handovers/A04.md) | Accounting_Basis__c field added to Financial_Spread__c (no compliance claim per policy) |
| NF-017 | candidate_field | P1 | A04 | A01;A02;A05 | implemented_unverified | approval-lifecycle-contract.md; permission-model-contract.md; data-contracts-a04.md; new force-app metadata (see handovers/A04.md) | Source_Statement_Type__c field added to Financial_Spread__c |
| NF-018 | candidate_field | P1 | A04 | A01;A02;A05 | implemented_unverified | approval-lifecycle-contract.md; permission-model-contract.md; data-contracts-a04.md; new force-app metadata (see handovers/A04.md) | New Financial_Spread_Snapshot_Value__c object (Frozen_Value/Frozen_Value_Status/Statement_Type/Line_Item_Code/Period_Label/Is_Calculated), Snapshot_Immutable validation rule |
| NF-019 | candidate_field | P1 | A05 | A01;A02;A04 | implemented_unverified | docs/financial-spreading/concurrency-contract.md Sec2 | disposition: reuse_existing -- RecordVersion = Salesforce's own standard LastModifiedDate, not a new custom field. Wiring through GraphQL query/types not yet done |
| NF-020 | candidate_field | P0 | A03 | A01;A02;A12 | implemented_unverified |  | add_field: PeriodStart. No existing field. period-model-contract.md SS2 |
| NF-021 | candidate_field | P0 | A03 | A01;A02;A12 | implemented_unverified |  | reuse_existing: Period_End_Date__c already serves this exactly. period-model-contract.md SS2 |
| NF-022 | candidate_field | P0 | A03 | A01;A02;A12 | implemented_unverified |  | merge_with_other_proposal + add_field: Period_Type__c answers a different question (actual/forecast) than PeriodBasis (granularity); new Period_Basis__c needed alongside it, not instead of it. period-model-contract.md SS2 |
| NF-023 | candidate_field | P0 | A03 | A01;A02;A12 | implemented_unverified |  | reuse_existing with documented limitation: Period_Type__c (Historical/Interim/Projected) covers actual-vs-forecast; no estimated/forecast sub-distinction exists, deliberately not added absent demonstrated need. period-model-contract.md SS2 |
| NF-024 | candidate_field | P0 | A03 | A01;A02;A12 | implemented_unverified |  | add_field: Is_Opening_Period__c (Checkbox on Financial_Period__c), simpler than the proposed Lookup shape -- design in period-model-contract.md SS3, not yet deployed |
| NF-025 | candidate_field | P0 | A03 | A01;A02;A12 | not_started |  | DEFERRED to A12 (ScenarioVersion overlaps Financial_Assumption__c scenario-scoping, A12s domain) -- explicitly NOT closed by A03, flagged so A12 does not assume otherwise. period-model-contract.md SS2 |
| NF-026 | candidate_field | P1 | A02 | A01;A04 | implemented_unverified | financial-policy.md SS11; data-contracts.md (Value_Status__c) | A03 implementation: evaluateFormulaWithStatus() in formulaEvaluator.ts, full 5-rule propagation + 2 documented interpretation calls, 19 new passing unit tests. NOT YET wired into financialGridColumnBuilder.tsx (depends on Value_Status__c deployment + A04 approval-recompute path). formula-engine-contract.md SS3 |
| NF-027 | candidate_field | P1 | A04 | A01;A02 | implemented_unverified | approval-lifecycle-contract.md; permission-model-contract.md; data-contracts-a04.md; new force-app metadata (see handovers/A04.md) | Source_Document__c field on new Financial_Line_Value_Evidence__c child object |
| NF-028 | candidate_field | P1 | A04 | A01;A02 | implemented_unverified | approval-lifecycle-contract.md; permission-model-contract.md; data-contracts-a04.md; new force-app metadata (see handovers/A04.md) | Source_Location__c field on new Financial_Line_Value_Evidence__c child object |
| NF-029 | candidate_field | P1 | A04 | A01;A02 | implemented_unverified | approval-lifecycle-contract.md; permission-model-contract.md; data-contracts-a04.md; new force-app metadata (see handovers/A04.md) | Reported_Value__c field on new Financial_Line_Value_Evidence__c child object |
| NF-030 | candidate_field | P1 | A04 | A01;A02 | implemented_unverified | approval-lifecycle-contract.md; permission-model-contract.md; data-contracts-a04.md; new force-app metadata (see handovers/A04.md) | Adjustment_Value__c field on new Financial_Line_Value_Evidence__c child object |
| NF-031 | candidate_field | P1 | A04 | A01;A02 | implemented_unverified | approval-lifecycle-contract.md; permission-model-contract.md; data-contracts-a04.md; new force-app metadata (see handovers/A04.md) | Adjustment_Reason__c field + Adjustment_Reason_Required validation rule on new Financial_Line_Value_Evidence__c |
| NF-032 | candidate_field | P1 | A04 | A01;A02 | implemented_unverified | approval-lifecycle-contract.md; permission-model-contract.md; data-contracts-a04.md; new force-app metadata (see handovers/A04.md) | Override_Approval__c field on new Financial_Line_Value_Evidence__c child object |
| NF-033 | candidate_field | P1 | A04 | A01;A02 | implemented_unverified | approval-lifecycle-contract.md; permission-model-contract.md; data-contracts-a04.md; new force-app metadata (see handovers/A04.md) | Input_Currency__c field on new Financial_Line_Value_Evidence__c child object |
| NF-034 | candidate_field | P1 | A04 | A01;A02 | implemented_unverified | approval-lifecycle-contract.md; permission-model-contract.md; data-contracts-a04.md; new force-app metadata (see handovers/A04.md) | FX_Rate__c + FX_Rate_Source__c fields on new Financial_Line_Value_Evidence__c child object |
| NF-035 | candidate_field | P1 | A12 | A01;A02 | implemented_unverified |  | Specified as contract only (deliberately not built same pass as NF-038 fix, to avoid delaying a working fix for optional scope) |
| NF-036 | candidate_field | P1 | A12 | A01;A02 | implemented_unverified |  | Specified as contract only, same as NF-035 |
| NF-037 | candidate_field | P1 | A12 | A01;A02 | implemented_unverified |  | Specified as contract only, same as NF-035 |
| NF-038 | candidate_field | P1 | A12 | A01;A02 | implemented_unverified |  | FIXED: projectionEngine.ts now takes per-scenario assumptions map. Resolves A03 deferred ScenarioVersion (NF-025) via merge |
| NF-039 | candidate_field | P0 | A07 | A01;A02 | implemented_unverified |  | All 22 add_field, closed as real deployed-source fields on IncomeStatement/BalanceSheet/CashFlowStatement. See business-statements-contract.md |
| NF-040 | candidate_field | P0 | A07 | A01;A02 | implemented_unverified |  | All 22 add_field, closed as real deployed-source fields on IncomeStatement/BalanceSheet/CashFlowStatement. See business-statements-contract.md |
| NF-041 | candidate_field | P0 | A07 | A01;A02 | implemented_unverified |  | All 22 add_field, closed as real deployed-source fields on IncomeStatement/BalanceSheet/CashFlowStatement. See business-statements-contract.md |
| NF-042 | candidate_field | P0 | A07 | A01;A02 | implemented_unverified |  | All 22 add_field, closed as real deployed-source fields on IncomeStatement/BalanceSheet/CashFlowStatement. See business-statements-contract.md |
| NF-043 | candidate_field | P0 | A07 | A01;A02 | implemented_unverified |  | All 22 add_field, closed as real deployed-source fields on IncomeStatement/BalanceSheet/CashFlowStatement. See business-statements-contract.md |
| NF-044 | candidate_field | P0 | A07 | A01;A02 | implemented_unverified |  | All 22 add_field, closed as real deployed-source fields on IncomeStatement/BalanceSheet/CashFlowStatement. See business-statements-contract.md |
| NF-045 | candidate_field | P0 | A07 | A01;A02 | implemented_unverified |  | All 22 add_field, closed as real deployed-source fields on IncomeStatement/BalanceSheet/CashFlowStatement. See business-statements-contract.md |
| NF-046 | candidate_field | P0 | A07 | A01;A02 | implemented_unverified |  | All 22 add_field, closed as real deployed-source fields on IncomeStatement/BalanceSheet/CashFlowStatement. See business-statements-contract.md |
| NF-047 | candidate_field | P0 | A07 | A01;A02 | implemented_unverified |  | All 22 add_field, closed as real deployed-source fields on IncomeStatement/BalanceSheet/CashFlowStatement. See business-statements-contract.md |
| NF-048 | candidate_field | P0 | A07 | A01;A02 | implemented_unverified |  | All 22 add_field, closed as real deployed-source fields on IncomeStatement/BalanceSheet/CashFlowStatement. See business-statements-contract.md |
| NF-049 | candidate_field | P0 | A07 | A01;A02 | implemented_unverified |  | All 22 add_field, closed as real deployed-source fields on IncomeStatement/BalanceSheet/CashFlowStatement. See business-statements-contract.md |
| NF-050 | candidate_field | P0 | A07 | A01;A02 | implemented_unverified |  | All 22 add_field, closed as real deployed-source fields on IncomeStatement/BalanceSheet/CashFlowStatement. See business-statements-contract.md |
| NF-051 | candidate_field | P0 | A07 | A01;A02 | implemented_unverified |  | All 22 add_field, closed as real deployed-source fields on IncomeStatement/BalanceSheet/CashFlowStatement. See business-statements-contract.md |
| NF-052 | candidate_field | P0 | A07 | A01;A02 | implemented_unverified |  | All 22 add_field, closed as real deployed-source fields on IncomeStatement/BalanceSheet/CashFlowStatement. See business-statements-contract.md |
| NF-053 | candidate_field | P0 | A07 | A01;A02 | implemented_unverified |  | All 22 add_field, closed as real deployed-source fields on IncomeStatement/BalanceSheet/CashFlowStatement. See business-statements-contract.md |
| NF-054 | candidate_field | P0 | A07 | A01;A02 | implemented_unverified |  | All 22 add_field, closed as real deployed-source fields on IncomeStatement/BalanceSheet/CashFlowStatement. See business-statements-contract.md |
| NF-055 | candidate_field | P0 | A07 | A01;A02 | implemented_unverified |  | All 22 add_field, closed as real deployed-source fields on IncomeStatement/BalanceSheet/CashFlowStatement. See business-statements-contract.md |
| NF-056 | candidate_field | P0 | A07 | A01;A02 | implemented_unverified |  | All 22 add_field, closed as real deployed-source fields on IncomeStatement/BalanceSheet/CashFlowStatement. See business-statements-contract.md |
| NF-057 | candidate_field | P0 | A07 | A01;A02 | implemented_unverified |  | All 22 add_field, closed as real deployed-source fields on IncomeStatement/BalanceSheet/CashFlowStatement. See business-statements-contract.md |
| NF-058 | candidate_field | P0 | A07 | A01;A02 | implemented_unverified |  | All 22 add_field, closed as real deployed-source fields on IncomeStatement/BalanceSheet/CashFlowStatement. See business-statements-contract.md |
| NF-059 | candidate_field | P0 | A07 | A01;A02 | implemented_unverified |  | All 22 add_field, closed as real deployed-source fields on IncomeStatement/BalanceSheet/CashFlowStatement. See business-statements-contract.md |
| NF-060 | candidate_field | P0 | A07 | A01;A02 | implemented_unverified |  | All 22 add_field, closed as real deployed-source fields on IncomeStatement/BalanceSheet/CashFlowStatement. See business-statements-contract.md |
| NF-061 | candidate_field | P1 | A08 | A01;A02 | implemented_unverified |  | Ownership_Share__c added to Financial_Detail_Item__c (Percent(5,2), reuses Financial_Assumption__c native-percent convention) |
| NF-062 | candidate_field | P1 | A08 | A01;A02 | implemented_unverified |  | Valuation_Date__c added to Financial_Detail_Item__c |
| NF-063 | candidate_field | P1 | A08 | A01;A02 | implemented_unverified |  | Encumbered_Amount__c added to Financial_Detail_Item__c |
| NF-064 | candidate_field | P1 | A08 | A01;A02 | implemented_unverified |  | Liquidity_Adjustment_Percent__c added to Financial_Detail_Item__c |
| NF-065 | candidate_field | P1 | A08 | A01;A02 | implemented_unverified |  | Implemented as PFS_ANNUAL_INCOME Financial_Line_Item__mdt row, not a Financial_Detail_Item__c field -- see guarantor-cashflow-contract.md SS3 for why |
| NF-066 | candidate_field | P1 | A08 | A01;A02 | implemented_unverified |  | Implemented as PFS_ANNUAL_LIVING_EXPENSE Financial_Line_Item__mdt row |
| NF-067 | candidate_field | P1 | A08 | A01;A02 | implemented_unverified |  | Implemented as PFS_DEBT_SERVICE Financial_Line_Item__mdt row (detail-aggregated from Mortgage_Detail rows, not editable) |
| NF-068 | candidate_field | P1 | A08 | A01;A02 | implemented_unverified |  | Guaranteed_Exposure__c (Lookup to Opportunity) added to Financial_Detail_Item__c; findDuplicateGuaranteedExposures() implements the duplicate-prevention half, tested |
| NF-069 | candidate_field | P1 | A06 | A01;A02 | implemented_unverified |  | Debt_Tranche__c field created (undeployed source) -- see lbo-loan-schedule-contract.md SS2. |
| NF-070 | candidate_field | P1 | A06 | A01;A02 | implemented_unverified |  | Debt_Tranche__c field created (undeployed source) -- see lbo-loan-schedule-contract.md SS2. |
| NF-071 | candidate_field | P1 | A06 | A01;A02 | implemented_unverified |  | Debt_Tranche__c field created (undeployed source) -- see lbo-loan-schedule-contract.md SS2. |
| NF-072 | candidate_field | P1 | A06 | A01;A02 | implemented_unverified |  | Debt_Tranche__c field created (undeployed source) -- see lbo-loan-schedule-contract.md SS2. |
| NF-073 | candidate_field | P1 | A06 | A01;A02 | implemented_unverified |  | Debt_Tranche__c field created (undeployed source) -- see lbo-loan-schedule-contract.md SS2. |
| NF-074 | candidate_field | P1 | A06 | A01;A02 | implemented_unverified |  | Debt_Tranche__c field created (undeployed source) -- see lbo-loan-schedule-contract.md SS2. |
| NF-075 | candidate_field | P1 | A06 | A01;A02 | implemented_unverified |  | Debt_Tranche__c field created (undeployed source) -- see lbo-loan-schedule-contract.md SS2. |
| NF-076 | candidate_field | P1 | A06 | A01;A02 | implemented_unverified |  | Debt_Tranche__c field created (undeployed source) -- see lbo-loan-schedule-contract.md SS2. |
| NF-077 | candidate_field | P1 | A06 | A01;A02 | implemented_unverified |  | Debt_Tranche__c field created (undeployed source) -- see lbo-loan-schedule-contract.md SS2. |
| NF-078 | candidate_field | P1 | A06 | A01;A02 | implemented_unverified |  | Mezzanine_Cash_Interest_Flag__c on Debt_Tranche__c (flag half) + new MEZZ_CASH_INTEREST line item (currency-flow half). |
| NF-079 | candidate_field | P1 | A06 | A01;A02 | implemented_unverified |  | Debt_Tranche__c field created (undeployed source) -- see lbo-loan-schedule-contract.md SS2. |
| NF-080 | candidate_field | P1 | A06 | A01;A02 | implemented_unverified |  | Implemented in src/editing/lboSponsorReturns.ts, tested. See lbo-returns-contract.md. |
| NF-081 | candidate_field | P1 | A06 | A01;A02 | implemented_unverified |  | Implemented in src/editing/lboSponsorReturns.ts, tested. See lbo-returns-contract.md. |
| NF-082 | candidate_field | P1 | A06 | A01;A02 | implemented_unverified |  | Implemented in src/editing/lboSponsorReturns.ts, tested. See lbo-returns-contract.md. |
| NF-083 | candidate_field | P1 | A06 | A01;A02 | implemented_unverified |  | Implemented in src/editing/lboSponsorReturns.ts, tested. See lbo-returns-contract.md. |
| NF-084 | candidate_field | P1 | A06 | A01;A02 | implemented_unverified |  | Implemented in src/editing/lboSponsorReturns.ts, tested. See lbo-returns-contract.md. |
| NF-085 | candidate_field | P1 | A06 | A01;A02 | implemented_unverified |  | Full sources-and-uses schedule deferred (lbo-returns-contract.md SS4) -- smaller ENTRY_EQUITY entry-period-anchoring fix recommended instead for this pass. |
| NF-086 | candidate_field | P1 | A09 | A01;A02 | implemented_unverified |  | Financial_AR_Invoice__c.Invoice_Identifier__c -- add_field, specified in abl-nolv-contract.md section 3 |
| NF-087 | candidate_field | P1 | A09 | A01;A02 | implemented_unverified |  | Financial_AR_Invoice__c.Debtor_Group__c -- add_field (free-text, no debtor registry object exists) |
| NF-088 | candidate_field | P1 | A09 | A01;A02 | implemented_unverified |  | Financial_AR_Invoice__c.Invoice_Date__c -- add_field |
| NF-089 | candidate_field | P1 | A09 | A01;A02 | implemented_unverified |  | Financial_AR_Invoice__c.Due_Date__c -- add_field |
| NF-090 | candidate_field | P1 | A09 | A01;A02 | implemented_unverified |  | Financial_AR_Invoice__c.Ineligibility_Reason__c (multi-select) -- add_field, fixes AT-024 double-exclusion |
| NF-091 | candidate_field | P1 | A09 | A01;A02 | implemented_unverified |  | not_applicable -- superseded by DEC-001 Statement_Type__c resolution |
| NF-092 | candidate_field | P1 | A09 | A01;A02 | implemented_unverified |  | Financial_Period__c.Appraisal_Date__c -- add_field, specified in abl-nolv-contract.md section 2 |
| NF-093 | candidate_field | P1 | A09 | A01;A02 | implemented_unverified |  | Financial_Period__c.Appraisal_Basis__c (GrossOLV/NetNOLV picklist) -- add_field |
| NF-094 | candidate_field | P1 | A09 | A01;A02 | implemented_unverified |  | Financial_Period__c.Costs_Included_In_NOLV__c (multi-select) -- add_field, direct FS-13 fix mechanism |
| NF-095 | candidate_field | P1 | A09 | A01;A02 | implemented_unverified |  | reuse_existing -- Financial_Detail_Item__c new Detail_Type__c=BBC_Reserve value |
| NF-096 | candidate_field | P1 | A09 | A01;A02 | implemented_unverified |  | Financial_Period__c.Certificate_As_Of__c (DateTime) -- add_field |
| NF-097 | candidate_field | P1 | A09 | A01;A02 | implemented_unverified |  | reuse_existing -- Financial_Period__c.Approved_Overadvance__c lookup to A04 Financial_Spread_Approval__c |
| NF-098 | candidate_field | P1 | A10 | A01;A02;A07 | implemented_unverified |  | Closed via new Financial_Detail_Item__c fields + CRENOI line items, see cre-noi-contract.md sections 1-2 |
| NF-099 | candidate_field | P1 | A10 | A01;A02;A07 | implemented_unverified |  | Closed via new Financial_Detail_Item__c fields + CRENOI line items, see cre-noi-contract.md sections 1-2 |
| NF-100 | candidate_field | P1 | A10 | A01;A02;A07 | implemented_unverified |  | Closed via new Financial_Detail_Item__c fields + CRENOI line items, see cre-noi-contract.md sections 1-2 |
| NF-101 | candidate_field | P1 | A10 | A01;A02;A07 | implemented_unverified |  | Closed via new Financial_Detail_Item__c fields + CRENOI line items, see cre-noi-contract.md sections 1-2 |
| NF-102 | candidate_field | P1 | A10 | A01;A02;A07 | implemented_unverified |  | Closed via new Financial_Detail_Item__c fields + CRENOI line items, see cre-noi-contract.md sections 1-2 |
| NF-103 | candidate_field | P1 | A10 | A01;A02;A07 | implemented_unverified |  | Closed via new Financial_Detail_Item__c fields + CRENOI line items, see cre-noi-contract.md sections 1-2 |
| NF-104 | candidate_field | P1 | A10 | A01;A02;A07 | implemented_unverified |  | Closed via new Financial_Detail_Item__c fields + CRENOI line items, see cre-noi-contract.md sections 1-2 |
| NF-105 | candidate_field | P1 | A10 | A01;A02;A07 | implemented_unverified |  | Closed via new Financial_Detail_Item__c fields + CRENOI line items, see cre-noi-contract.md sections 1-2 |
| NF-106 | candidate_field | P1 | A10 | A01;A02;A07 | implemented_unverified |  | Closed via new Financial_Detail_Item__c fields + CRENOI line items, see cre-noi-contract.md sections 1-2 |
| NF-107 | candidate_field | P1 | A10 | A01;A02;A07 | implemented_unverified |  | Closed via new Financial_Detail_Item__c fields + CRENOI line items, see cre-noi-contract.md sections 1-2 |
| NF-108 | candidate_field | P1 | A10 | A01;A02;A07 | implemented_unverified |  | Closed via new Financial_Detail_Item__c fields + CRENOI line items, see cre-noi-contract.md sections 1-2 |
| NF-109 | candidate_field | P1 | A10 | A01;A02;A07 | implemented_unverified |  | Closed via new Financial_Detail_Item__c fields + CRENOI line items, see cre-noi-contract.md sections 1-2 |
| NF-110 | candidate_field | P1 | A10 | A01;A02;A07 | implemented_unverified |  | Closed via new Financial_Detail_Item__c fields + CRENOI line items, see cre-noi-contract.md sections 1-2 |
| NF-111 | candidate_field | P1 | A10 | A01;A02;A07 | implemented_unverified |  | Closed via new Financial_Detail_Item__c fields + CRENOI line items, see cre-noi-contract.md sections 1-2 |
| NF-112 | candidate_field | P1 | A10 | A01;A02;A07 | implemented_unverified |  | Closed via new Financial_Detail_Item__c fields + CRENOI line items, see cre-noi-contract.md sections 1-2 |
| NF-113 | candidate_field | P0 | A11 | A01;A02 | implemented_unverified |  | add_relation -- Original_Budget__c field on new Construction_Draw_Item__c (source written) |
| NF-114 | candidate_field | P0 | A11 | A01;A02 | implemented_unverified |  | add_relation -- Approved_Change_Orders__c field on new Construction_Draw_Item__c (source written) |
| NF-115 | candidate_field | P0 | A11 | A01;A02 | implemented_unverified |  | add_relation -- Forecast_Cost_To_Complete__c field on new Construction_Draw_Item__c (source written) |
| NF-116 | candidate_field | P0 | A11 | A01;A02 | implemented_unverified |  | add_relation -- Work_Certified__c field on new Construction_Draw_Item__c (source written) |
| NF-117 | candidate_field | P0 | A11 | A01;A02 | implemented_unverified |  | add_relation -- Draw_Requested__c field on new Construction_Draw_Item__c (source written) |
| NF-118 | candidate_field | P0 | A11 | A01;A02 | implemented_unverified |  | add_relation -- Draw_Approved__c field on new Construction_Draw_Item__c (source written) |
| NF-119 | candidate_field | P0 | A11 | A01;A02 | implemented_unverified |  | add_relation -- Draw_Paid__c field on new Construction_Draw_Item__c (source written); feeds CUMUL_DRAW |
| NF-120 | candidate_field | P0 | A11 | A01;A02 | implemented_unverified |  | add_relation -- Payment_Date__c field + Payment_Date_Required_If_Paid validation rule on Construction_Draw_Item__c (source written) |
| NF-121 | candidate_field | P0 | A11 | A01;A02 | implemented_unverified |  | add_relation -- Retainage_Eligible_Base__c field on Construction_Draw_Item__c (source written) |
| NF-122 | candidate_field | P0 | A11 | A01;A02 | implemented_unverified |  | add_relation -- Retainage_Released__c field on Construction_Draw_Item__c (source written) |
| NF-123 | candidate_field | P0 | A11 | A01;A02 | implemented_unverified |  | add_relation -- Reserve_Used__c field on Construction_Draw_Item__c (source written) |
| NF-124 | candidate_field | P0 | A11 | A01;A02 | implemented_unverified |  | add_relation -- Equity_Funded__c field on Construction_Draw_Item__c (source written) |
| NF-125 | candidate_field | P0 | A11 | A01;A02 | implemented_unverified |  | add_relation -- Inspection_Status__c picklist field on Construction_Draw_Item__c (source written) |
| NF-126 | candidate_field | P0 | A11 | A01;A02 | implemented_unverified |  | add_relation -- Lien_Evidence__c field on Construction_Draw_Item__c (source written) |
| AT-001 | acceptance_test | P0 | A14 | A07 | not_started |  |  |
| AT-002 | acceptance_test | P0 | A14 | A07 | not_started |  |  |
| AT-003 | acceptance_test | P0 | A14 | A03 | in_progress |  | Traced via code (not yet an executable fixture in repo): a+b+c/d=4 confirmed from formulaEvaluator.ts. Hand to A03/A14 to add as a real test |
| AT-004 | acceptance_test | P0 | A14 | A07 | not_started |  |  |
| AT-005 | acceptance_test | P0 | A14 | A07 | not_started |  |  |
| AT-006 | acceptance_test | P0 | A14 | A07 | not_started |  |  |
| AT-007 | acceptance_test | P1 | A14 | A07 | not_started |  |  |
| AT-008 | acceptance_test | P0 | A14 | A02;A07 | not_started |  |  |
| AT-009 | acceptance_test | P0 | A14 | A02 | not_started |  |  |
| AT-010 | acceptance_test | P0 | A14 | A02 | not_started |  |  |
| AT-011 | acceptance_test | P0 | A14 | A02 | not_started |  |  |
| AT-012 | acceptance_test | P0 | A14 | A03 | not_started |  |  |
| AT-013 | acceptance_test | P0 | A14 | A03 | not_started |  |  |
| AT-014 | acceptance_test | P0 | A14 | A03 | not_started |  |  |
| AT-015 | acceptance_test | P1 | A14 | A03;A06 | not_started |  |  |
| AT-016 | acceptance_test | P0 | A14 | A03 | not_started |  |  |
| AT-017 | acceptance_test | P1 | A14 | A04 | not_started |  |  |
| AT-018 | acceptance_test | P1 | A14 | A06 | not_started |  |  |
| AT-019 | acceptance_test | P1 | A14 | A06 | not_started |  |  |
| AT-020 | acceptance_test | P0 | A14 | A06 | not_started |  |  |
| AT-021 | acceptance_test | P1 | A14 | A06 | not_started |  |  |
| AT-022 | acceptance_test | P0 | A14 | A09 | not_started |  |  |
| AT-023 | acceptance_test | P1 | A14 | A09 | in_progress |  | Blocked on A02 discriminator-field spec (DEC-001 accepted); cannot pass until field exists and is populated |
| AT-024 | acceptance_test | P1 | A14 | A09 | not_started |  |  |
| AT-025 | acceptance_test | P1 | A14 | A09 | not_started |  |  |
| AT-026 | acceptance_test | P1 | A14 | A08 | not_started |  |  |
| AT-027 | acceptance_test | P1 | A14 | A05;A10 | not_started |  |  |
| AT-028 | acceptance_test | P1 | A14 | A10 | not_started |  |  |
| AT-029 | acceptance_test | P0 | A14 | A10 | not_started |  |  |
| AT-030 | acceptance_test | P0 | A14 | A11 | implemented_unverified | src/tests/constructionDrawdown.test.ts | Literal gate (prior funded 100, approved 50, paid 0 -> cumulative remains 100) now has a passing, dedicated test. 752/752 full suite passing, independently confirmed by A00. Final AT-030 certification is still A14/QA's role, not self-claimed here |
| AT-031 | acceptance_test | P0 | A14 | A11 | not_started |  |  |
| AT-032 | acceptance_test | P0 | A14 | A11 | not_started |  |  |
| AT-033 | acceptance_test | P1 | A14 | A11 | not_started |  |  |
| AT-034 | acceptance_test | P1 | A14 | A12 | not_started |  |  |
| AT-035 | acceptance_test | P1 | A14 | A12 | not_started |  |  |
| AT-036 | acceptance_test | P1 | A14 | A05 | not_started |  |  |
| AT-037 | acceptance_test | P1 | A14 | A05 | not_started |  |  |
| AT-038 | acceptance_test | P1 | A14 | A05 | not_started |  |  |
| AT-039 | acceptance_test | P1 | A14 | A04 | not_started |  |  |
| AT-040 | acceptance_test | P1 | A14 | A04 | not_started |  |  |
| AT-041 | acceptance_test | P2 | A14 | A13 | not_started |  |  |
| AT-042 | acceptance_test | P2 | A14 | A13 | not_started |  |  |
| AT-043 | acceptance_test | P1 | A14 | A15 | not_started |  |  |
