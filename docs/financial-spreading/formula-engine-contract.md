# Formula engine contract (A03)

Owner: A03. Status: grammar contract `implemented_unverified` -> partially `verified` where real tests exist (see evidence below — A14 must still independently confirm). Binding on A06-A11 when writing or modifying any `Financial_Line_Item__mdt.Formula__c` string, and on A04 for the engine-version identifier it must record in `ApprovedSnapshot` (NF-018).

Closes primary ownership of: FS-08, FS-11, FS-15. Grounded in `architecture-map.md` §1 (A01's original trace) and `financial-policy.md` §7/§11 (A02's ValueStatus/FormulaVersion policy) — this document ratifies and extends those, it does not redo them.

---

## 1. The grammar, ratified (FS-08)

The grammar A01 traced from `src/editing/formulaEvaluator.ts` is now the **formally ratified contract**, not merely an observation:

- A `+`/`-` chain of (optionally `PREFIX.CODE` or `PREV_PERIOD(...)`-wrapped) codes, left to right.
- At most one top-level `/`: the formula splits into exactly one numerator chain and one denominator chain via a plain string split — **not** operator precedence. `a+b+c/d` means `(a+b+c)/d`, never `a+b+(c/d)`.
- A separate, mutually exclusive `*` chain (never mixed with `+`/`-` in the same formula).
- `MIN(expr1, expr2)` / `MAX(expr1, expr2)`, `IRR(expr)` — each only ever as the whole formula.
- No parentheses outside `PREV_PERIOD(...)`. No nested division. No general expression grammar.

This is deliberately minimal and will remain so — `MASTER_PROMPT.md`'s own instruction is to "test the existing parser before changing its grammar... do not assume Excel operator precedence," not to replace it with one. There is currently no evidence of a business need for a richer grammar (nested parens, multiple divisions) that this shape cannot already express via the existing `MIN`/`MAX`/`IRR`/cross-statement/`PREV_PERIOD` primitives.

### AT-003 / FS-08's acceptance gate — answered, with a real executable fixture

`a+b+c/d` with a=100, b=200, c=300, d=150 evaluates to **4** (`(100+200+300)/150`), not 302. This is no longer just a code-trace claim — it is now a real, passing, committed test:

- `src/tests/formulaEvaluator.test.ts`, describe block `"formulaEvaluator: FS-08 AT-003 — a+b+c/d grammar fixture"` — two tests: the literal AT-003 fixture, and a second test proving this is not a synthetic edge case by evaluating the REAL, currently-deployed `KeyRatios.CURRENT_RATIO` formula shape (`BS.CASH + BS.AR + BS.INVENTORY / BS.AP`) with the exact same numbers, confirming it resolves identically (4).
- Both pass. Verified by running `npx vitest run` from `force-app/main/default/uiBundles/sfspreadsheet/` — see Tests section below for the full run.

### Is `a+b+c/d = 4` the intended semantics going forward, or does it need to change?

**This is an engineering-grammar question A03 can answer, not a financial-policy question requiring the user's sign-off** — unlike DEC-001 (which was genuinely a credit-policy judgment call about whether two numbers should be allowed to differ), this is a question about what a specific, already-written formula string *means*, which is answerable by reading the formula's own intent from its label and the ratio it's supposed to compute.

Verdict: **the grammar is correct as currently implemented, and `CURRENT_RATIO`'s formula string is the one that's wrong relative to its own intent** — a Current Ratio is universally defined as (total current assets) / (total current liabilities). `BS.CASH + BS.AR + BS.INVENTORY / BS.AP`, under this grammar, computes exactly that: numerator = `CASH + AR + INVENTORY` (the three current-asset line items), denominator = `AP` (the one current-liability line item modeled today). The grammar is doing precisely what a Current Ratio formula should do — the apparent "bug" A01 flagged was a surface-level ambiguity (does `/` bind before or after the `+` chain?), not an actual defect once the grammar's real, confirmed semantics are applied.

**This reclassifies FS-02's broader finding** (the real limitation is that `AP` alone is a poor proxy for "total current liabilities" — current debt, accruals, and taxes are missing, per A07's own FL-002/FL-003 remit), not FS-08's grammar question, which is now closed. No migration is needed for the grammar itself — nothing is changing here. **Binding this to a `FormulaVersion` (see §4 below) is still required**, not because the semantics are changing, but because A02's policy requires every formula to be version-pinned before any future change, and this is the first version to pin.

No further user decision is needed on this specific point — flagging it as closed, not escalating it the way DEC-001 was, since it does not require a business-policy judgment call.

## 2. Precedence, grouping, cycles, errors — the contract for A06-A11 writing NEW formulas

- **No implicit precedence.** A `/` always divides the ENTIRE left-hand chain by the entire right-hand chain. If a new formula needs "add X, then divide only Y by Z, then add the result to X," that is NOT expressible in this grammar directly — it must be expressed as a new intermediate calculated row (a Subtotal) that computes `Y/Z` first, then a second row that adds `X` to that Subtotal's code. Do not attempt to write a formula that relies on an unstated precedence rule; if the existing primitives can't express the intended calculation, escalate to A03 for a grammar extension request (per `SHARED_RULES.md`'s "Submit contract-change requests through the lead agent") rather than writing a string whose actual evaluated meaning differs from its label's apparent intent.
- **Grouping**: only `PREV_PERIOD(...)`'s own parens are permitted. No other parenthetical grouping exists. `MIN`/`MAX`/`IRR` provide the only other "grouping"-like structure, and each occupies the WHOLE formula — never nest a `+`/`-` chain containing a bare `MIN(...)` as one of its terms; if that shape is needed, it must become its own intermediate row.
2
- **Cycle detection**: already implemented (not new) — `financialGridColumnBuilder.tsx`'s `evaluateRowForPeriod` tracks a `visiting` set keyed `${statementType}:${code}`, namespaced per statement so a same-named code across two statements is never falsely treated as the same cycle node. A same-period cycle resolves to `0` (a correctly-caught cycle, not a crash) via the `visiting.has(visitKey)` short-circuit. **A valid prior-period roll-forward through `PREV_PERIOD(...)` is explicitly NOT a cycle** — confirmed, `resolvePrevPeriod` always evaluates against `allPeriods[periodIndex - 1]` with a **fresh** `visiting` set (`new Set()`, not the caller's), so a legitimate `CUMUL_DRAW = PREV_PERIOD(CUMUL_DRAW) + NET_DRAW` roll-forward chain never trips the same-period cycle guard, exactly per `SHARED_RULES.md`'s explicit requirement.
- **Invalid codes**: `parseCodeToken` already throws a readable `Error` for a malformed token (bad prefix shape, literal number, unbalanced parens) — confirmed by the existing test suite's own `"rejects a token that isn't a valid code"` and related cases. No new code change was needed here; A06-A11 should treat a thrown parse error as a deploy-time/test-time signal that a new `Formula__c` string is malformed, not something the live grid should ever surface to an end user as a runtime crash (template validation is a separate concern from this file; flagging that template-level validation of `Formula__c` strings before deploy is not yet built, if A04/A15 want to add a pre-deploy formula lint step).
- **Unsupported prefix/statement reference**: `resolveCrossStatement`/`resolvePrevPeriod` both return `null`/`undefined` for an unrecognized prefix or a code that doesn't exist on the target statement — this resolves as "missing" under the existing evaluator (0) or, under the new status-aware path (§3), as `Missing`. This is correct and requires no change.

## 3. ValueStatus propagation engine — implemented and tested (NF-026, financial-policy.md §11)

**Real code change, not just a design document.** `src/editing/formulaEvaluator.ts` now exports a second, parallel evaluation path:

```ts
export type ValueStatus = "EnteredZero" | "Missing" | "NotApplicable" | "Invalid";
export interface StatusedValue { value: number | null; status: ValueStatus; }
export function evaluateFormulaWithStatus(
  formula: string,
  valuesByCode: Map<string, StatusedValue>,
  resolveCrossStatement?: (statementPrefix: string, code: string) => StatusedValue | undefined,
  resolvePrevPeriod?: (code: string, statementPrefix: string | null) => StatusedValue | undefined,
  resolveHoldingPeriodYears?: () => number | null,
): StatusedValue
```

This is **additive**, not a replacement — `evaluateFormula`/`parseFormula` are completely unchanged (confirmed: all 600 pre-existing tests still pass with zero modifications to their expectations). The live, mid-entry grid rendering path (`financialGridColumnBuilder.tsx`) keeps using the original `evaluateFormula`, which is correct UX for a cell the user hasn't finished typing into yet ("missing means 0 so a Subtotal renders a number while you're mid-entry" is the right behavior for that path). `evaluateFormulaWithStatus` is the new path for wherever an AUTHORITATIVE calculation is needed — the approval-time recompute A04 is building (FS-12/FS-25), and any future server-side/Apex evaluation.

**Exact propagation rules implemented** (financial-policy.md §11, verbatim):
1. Any input `Invalid` -> result `Invalid` (highest precedence).
2. Else any input `Missing` -> result `Missing`.
3. Else every input `NotApplicable` -> result `NotApplicable`.
4. Else evaluate normally (`EnteredZero` participates as a real 0).
5. A denominator that resolves to a confirmed `EnteredZero` zero -> `Invalid` (not a silent `null`/0/Infinity). A `Missing` or `NotApplicable` denominator is caught by rules 2/3 first and never reaches rule 5.

**Two implementation interpretations I decided, not escalated** (engineering detail, not a new financial-policy judgment call — flagged for A02/A04 to confirm in their own review, not blocking on the user):
- **(a)** Rule 3 ("every input NotApplicable") only fires when ALL inputs are `NotApplicable`. A MIX of `NotApplicable` and normal/`EnteredZero` inputs is NOT blocked — `NotApplicable` contributes the identity element (0 for `+`/`-`, 1 for `*`) to the surrounding operation, since "not applicable" means "this term contributes nothing," which is different from `Missing`'s "this term should exist and doesn't."
- **(b)** An unresolved code (no map entry, no resolver match) is treated as `Missing`, not a silent `EnteredZero`-style 0 — this is the actual mechanism that reverses today's "missing input -> 0" behavior, scoped only to this new status-aware path (the plain `evaluateFormula` is untouched and keeps its original behavior).

A04 should confirm these two choices make sense for the approval snapshot's needs; if either needs to change, it's a contained edit to `combineStatuses`/`resolveTokenStatus` in `formulaEvaluator.ts`, not a grammar change.

### Test evidence (real, run, not claimed)

```
cd force-app/main/default/uiBundles/sfspreadsheet
npx vitest run
```
Result: **Test Files: 52 passed (52). Tests: 621 passed (621).** (Baseline before this change: 600/600 — 21 new tests added across the FS-08/AT-003 fixture and the full `evaluateFormulaWithStatus` propagation suite, covering all 5 rules, both interpretation decisions, MIN/MAX, product chains, IRR, and PREV_PERIOD, zero regressions.)

```
npm run build
```
Result: **Exit 0.** 2114 modules transformed, same pre-existing zod/v4 Rollup comment-annotation notices as A01's baseline (unrelated to this change, inside `node_modules`), same chunk-size advisory.

```
npm run lint
```
Result: **Exit 0. 0 errors, 14 warnings** — identical count and identical files to A01's documented baseline (`baseline-results.md`). Zero new warnings introduced by this change.

### What is NOT yet done (honest gap, not claimed as complete)

`evaluateFormulaWithStatus` is tested in isolation against hand-built `Map<string, StatusedValue>` fixtures — it is **not yet wired into** `financialGridColumnBuilder.tsx`'s `evaluateRowForPeriod`, because that wiring depends on `Value_Status__c` actually existing on `Financial_Line_Value__c` (A02's data-contracts.md, not yet deployed) and on A04's approval-snapshot mechanism deciding when/where the authoritative (status-aware) recompute actually runs. This is intentional: A02 explicitly said not to block engine work on a schema deployment that hasn't happened, but wiring the two together is real, not-yet-done future work for whoever builds the approval-time recompute path (most likely A04, consulting A03).

## 4. Engine-version identifier (for A04's `ApprovedSnapshot`, NF-018)

A04's `ApprovedSnapshot` must record "the engine version in effect" at approval time per `financial-policy.md` §7's `FormulaVersion` requirement. A03 defines this identifier so A04 does not invent a competing scheme:

**Contract**: the engine version recorded in any `ApprovedSnapshot` is a **two-part composite string**: `"{engineVersion}/{formulaVersionSnapshot}"`, where:
- `engineVersion` is a plain semantic-ish integer tag for `formulaEvaluator.ts`'s own grammar/evaluation-logic version, starting at `"1"` for the grammar as ratified in §1-§2 above (the original `evaluateFormula`/`parseFormula` grammar) and incrementing only when the GRAMMAR ITSELF changes (a new operator, a new function, a changed precedence rule) — NOT when a bug is fixed that doesn't change grammar semantics, and NOT when `evaluateFormulaWithStatus` (§3) gains new internal logic, since that's a separate, additive evaluation mode layered on the same grammar, not a grammar version change itself. This document establishes `engineVersion = "1"` as current.
- `formulaVersionSnapshot` is a per-formula record: for every `(Statement_Type__c, Code__c)` pair whose `Formula__c` contributed to the approved result, the specific `Formula_Version__c` value (A02's NF-006 field, not yet deployed) in effect at calculation time, concatenated/serialized in a stable, sorted order (e.g. `"BBC_INV_RAW:v1,CURRENT_RATIO:v2,..."`) so the snapshot is reproducible without needing today's live metadata to still match.

**Why two parts, not one**: `engineVersion` alone can't prove which exact formula TEXT was used (two spreads approved under the same engine version could still have used different, sequential edits to the same formula code if `Formula_Version__c` incremented between them) — and `formulaVersionSnapshot` alone can't prove the EVALUATION LOGIC (grammar/propagation rules) used to interpret those formula strings was the same. Both together is what makes "recompute and store an immutable approved snapshot with template and engine versions" (FS-12's exact wording) actually reproducible.

A04 should treat this string as opaque at the point of storage (just persist it on `ApprovedSnapshot`) and call back into A03's evaluator (whichever version is live at the time) only when actually reproducing a historical result for comparison — which itself requires a versioned evaluator strategy A03 has not yet built (today there is only one, current `formulaEvaluator.ts`; a genuine `engineVersion = "2"` grammar change would require keeping the `"1"` logic available alongside it, which is real future work flagged here, not solved in this pass).

## 5. Period model — NF-020 through NF-025 (FS-11)

See the companion document, `period-model-contract.md`, for the full field-by-field disposition (reuse vs. new) and the opening-balance/period-reorder design — kept separate from this formula-grammar document for clarity, per A02's own `financial-policy.md`/`data-contracts.md` split pattern.

## 6. Cross-statement coverage — FS-15

See `period-model-contract.md` §4 for the proposed prefixes and dependency-graph/cycle-detection rule for `BorrowingBaseCertificate`, `ABL_NOLV_Waterfall`, and `CRE_Construction_Drawdown` — kept in the same document as the period model since both are period/dependency-graph concerns, distinct from this document's pure formula-grammar focus.
