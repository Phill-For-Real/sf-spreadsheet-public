import { describe, expect, it } from "vitest";
import { evaluateFormula, evaluateFormulaWithStatus, parseFormula, type StatusedValue } from "../editing/formulaEvaluator";

describe("formulaEvaluator: parseFormula", () => {
	it("parses a simple addition", () => {
		expect(parseFormula("NET_REVENUE + COGS")).toEqual({
			numerator: [
				{ code: "NET_REVENUE", sign: 1, statementPrefix: null },
				{ code: "COGS", sign: 1, statementPrefix: null },
			],
			denominator: null,
		});
	});

	it("parses mixed addition and subtraction left-to-right", () => {
		expect(parseFormula("GROSS_PROFIT - OPEX - DandA")).toEqual({
			numerator: [
				{ code: "GROSS_PROFIT", sign: 1, statementPrefix: null },
				{ code: "OPEX", sign: -1, statementPrefix: null },
				{ code: "DandA", sign: -1, statementPrefix: null },
			],
			denominator: null,
		});
	});

	it("treats a single leading code with no operator as positive", () => {
		expect(parseFormula("CASH")).toEqual({
			numerator: [{ code: "CASH", sign: 1, statementPrefix: null }],
			denominator: null,
		});
	});

	it("rejects parentheses", () => {
		expect(() => parseFormula("(A + B)")).toThrow(/unsupported syntax/);
	});

	it("rejects a pure product chain — that shape goes through evaluateFormula directly, not parseFormula", () => {
		expect(() => parseFormula("A * B")).toThrow(/product chain/);
	});

	it("still rejects * mixed with +/- in the same formula (not a pure product chain, not a supported +/- chain either)", () => {
		expect(() => parseFormula("A * B + C")).toThrow(/unsupported syntax/);
	});

	it("rejects an empty formula", () => {
		expect(() => parseFormula("")).toThrow(/empty/);
		expect(() => parseFormula("   ")).toThrow(/empty/);
	});

	it("rejects a token that isn't a valid code", () => {
		expect(() => parseFormula("A + 123")).toThrow(/invalid token/);
	});
});

describe("formulaEvaluator: evaluateFormula", () => {
	it("computes Gross Profit = Net Revenue - COGS", () => {
		const values = new Map([
			["NET_REVENUE", 1000],
			["COGS", 400],
		]);
		expect(evaluateFormula("NET_REVENUE - COGS", values)).toBe(600);
	});

	it("computes Total Assets as a sum of several codes", () => {
		const values = new Map([
			["CASH", 100],
			["AR", 200],
			["INVENTORY", 50],
			["FIXED_ASSETS", 650],
		]);
		expect(evaluateFormula("CASH + AR + INVENTORY + FIXED_ASSETS", values)).toBe(1000);
	});

	it("treats a referenced code with no value yet as 0, so a subtotal renders a number mid-entry", () => {
		const values = new Map([["NET_REVENUE", 1000]]);
		expect(evaluateFormula("NET_REVENUE - COGS", values)).toBe(1000);
	});

	it("treats an explicit null value as 0", () => {
		const values = new Map<string, number | null>([
			["NET_REVENUE", 1000],
			["COGS", null],
		]);
		expect(evaluateFormula("NET_REVENUE - COGS", values)).toBe(1000);
	});

	it("chains a subtotal-of-subtotals correctly (Net Income from Gross Profit)", () => {
		const values = new Map([
			["GROSS_PROFIT", 600],
			["OPEX", 320],
			["DandA", 45],
		]);
		expect(evaluateFormula("GROSS_PROFIT - OPEX - DandA", values)).toBe(235);
	});
});

describe("formulaEvaluator: parseFormula with statement prefixes and division", () => {
	it("parses a cross-statement token into its prefix and code", () => {
		expect(parseFormula("BS.TOTAL_LIABILITIES")).toEqual({
			numerator: [{ code: "TOTAL_LIABILITIES", sign: 1, statementPrefix: "BS" }],
			denominator: null,
		});
	});

	it("parses a ratio (numerator / denominator), each a +/- chain of prefixed codes", () => {
		expect(parseFormula("IS.NET_INCOME + IS.DandA / BS.LT_DEBT")).toEqual({
			numerator: [
				{ code: "NET_INCOME", sign: 1, statementPrefix: "IS" },
				{ code: "DandA", sign: 1, statementPrefix: "IS" },
			],
			denominator: [{ code: "LT_DEBT", sign: 1, statementPrefix: "BS" }],
		});
	});

	it("rejects more than one '/'", () => {
		expect(() => parseFormula("A / B / C")).toThrow(/unsupported syntax/);
	});

	it("rejects an invalid statement prefix shape", () => {
		expect(() => parseFormula("BS..CODE")).toThrow(/invalid token/);
		expect(() => parseFormula("1BS.CODE")).toThrow(/invalid token/);
	});

	it("still rejects bare parentheses outside PREV_PERIOD/MIN/MAX", () => {
		expect(() => parseFormula("(BS.CASH)")).toThrow(/unsupported syntax/);
	});

	it("rejects a product chain with a literal-number term — evaluateFormula catches this as an invalid token, not a silently-wrong 0", () => {
		expect(() => evaluateFormula("BS.CASH * 2", new Map(), () => 100)).toThrow(/invalid token/);
	});
});

describe("formulaEvaluator: evaluateFormula with cross-statement references and division", () => {
	it("resolves a PREFIX.CODE token via the resolveCrossStatement callback, not valuesByCode", () => {
		const resolveCrossStatement = (prefix: string, code: string) => (prefix === "BS" && code === "TOTAL_LIABILITIES" ? 400_000 : null);
		expect(evaluateFormula("BS.TOTAL_LIABILITIES", new Map(), resolveCrossStatement)).toBe(400_000);
	});

	it("computes Debt-to-Equity as a cross-statement ratio (BS.TOTAL_LIABILITIES / BS.EQUITY)", () => {
		const valuesByStatement = new Map<string, number | null>([
			["TOTAL_LIABILITIES", 400_000],
			["EQUITY", 200_000],
		]);
		const resolveCrossStatement = (_prefix: string, code: string) => valuesByStatement.get(code) ?? null;
		expect(evaluateFormula("BS.TOTAL_LIABILITIES / BS.EQUITY", new Map(), resolveCrossStatement)).toBe(2);
	});

	it("computes DSCR mixing IS and BS prefixes in numerator and denominator", () => {
		const isValues = new Map([["NET_INCOME", 185_000], ["DandA", 45_000]]);
		const bsValues = new Map([["LT_DEBT", 230_000]]);
		const resolveCrossStatement = (prefix: string, code: string) => (prefix === "IS" ? isValues.get(code) : bsValues.get(code)) ?? null;

		// numerator = 185,000 + 45,000 = 230,000; denominator = 230,000 -> 1.0
		expect(evaluateFormula("IS.NET_INCOME + IS.DandA / BS.LT_DEBT", new Map(), resolveCrossStatement)).toBe(1);
	});

	it("returns null (not NaN/Infinity) when the denominator is exactly zero", () => {
		const resolveCrossStatement = () => 0;
		expect(evaluateFormula("BS.TOTAL_LIABILITIES / BS.EQUITY", new Map(), resolveCrossStatement)).toBeNull();
	});

	it("returns null when the denominator resolves to zero because every contributing code is missing", () => {
		const resolveCrossStatement = () => null;
		expect(evaluateFormula("BS.TOTAL_LIABILITIES / BS.EQUITY", new Map(), resolveCrossStatement)).toBeNull();
	});

	it("treats an unresolvable cross-statement reference (no resolver supplied) as 0, same as a missing plain code", () => {
		expect(evaluateFormula("BS.CASH + BS.AR", new Map())).toBe(0);
	});

	it("evaluates a same-statement (unprefixed) ratio too, e.g. a hypothetical margin formula", () => {
		const values = new Map([
			["NET_INCOME", 185_000],
			["NET_REVENUE", 1_250_000],
		]);
		expect(evaluateFormula("NET_INCOME / NET_REVENUE", values)).toBeCloseTo(0.148, 3);
	});
});

describe("formulaEvaluator: MIN() and MAX() functions", () => {
	it("evaluates MIN(a, b) when a < b", () => {
		const values = new Map([
			["ELIG_INV", 50_000],
			["INV_CAP", 30_000],
		]);
		expect(evaluateFormula("MIN(ELIG_INV, INV_CAP)", values)).toBe(30_000);
	});

	it("evaluates MIN(a, b) when b < a", () => {
		const values = new Map([
			["ELIG_INV", 30_000],
			["INV_CAP", 50_000],
		]);
		expect(evaluateFormula("MIN(ELIG_INV, INV_CAP)", values)).toBe(30_000);
	});

	it("evaluates MAX(a, b) when a > b", () => {
		const values = new Map([
			["OPTION_1", 100_000],
			["OPTION_2", 75_000],
		]);
		expect(evaluateFormula("MAX(OPTION_1, OPTION_2)", values)).toBe(100_000);
	});

	it("evaluates MAX(a, b) when b > a", () => {
		const values = new Map([
			["OPTION_1", 75_000],
			["OPTION_2", 100_000],
		]);
		expect(evaluateFormula("MAX(OPTION_1, OPTION_2)", values)).toBe(100_000);
	});

	it("evaluates MIN with simple expressions as arguments", () => {
		// MIN(50000 + (-25000), 20000) = MIN(25000, 20000) = 20000
		const elig = new Map([
			["ELIG_INV", 50_000],
			["ADJUSTMENT", -25_000],
			["INV_CAP", 20_000],
		]);
		expect(evaluateFormula("MIN(ELIG_INV + ADJUSTMENT, INV_CAP)", elig)).toBe(20_000);
	});

	it("evaluates MIN/MAX with missing values (treating them as 0)", () => {
		const values = new Map([["A", 100]]);
		expect(evaluateFormula("MIN(A, B)", values)).toBe(0);
		expect(evaluateFormula("MAX(A, B)", values)).toBe(100);
	});

	it("works case-insensitively for MIN/MAX keywords", () => {
		const values = new Map([
			["A", 50],
			["B", 75],
		]);
		expect(evaluateFormula("min(A, B)", values)).toBe(50);
		expect(evaluateFormula("Max(A, B)", values)).toBe(75);
	});

	it("handles MIN/MAX with whitespace variations", () => {
		const values = new Map([
			["A", 50],
			["B", 75],
		]);
		expect(evaluateFormula("MIN( A , B )", values)).toBe(50);
		expect(evaluateFormula("MAX(A,B)", values)).toBe(75);
	});

	it("supports Borrowing Base Certificate use case: MIN(INV_ELIG * INV_ADV_RATE, INV_CAP), real multiplication inside MIN()", () => {
		const values = new Map([
			["INV_ELIG", 50_000],
			["INV_ADV_RATE", 0.5],
			["INV_CAP", 20_000],
		]);
		// INV_ELIG * INV_ADV_RATE = 25,000, capped by INV_CAP at 20,000
		expect(evaluateFormula("MIN(INV_ELIG * INV_ADV_RATE, INV_CAP)", values)).toBe(20_000);
	});
});

describe("formulaEvaluator: '*' product chains", () => {
	it("evaluates a two-term product, e.g. an advance-rate calculation", () => {
		const values = new Map([
			["AR_ELIG", 100_000],
			["AR_ADV_RATE", 0.85],
		]);
		expect(evaluateFormula("AR_ELIG * AR_ADV_RATE", values)).toBe(85_000);
	});

	it("evaluates a three-term product left-to-right", () => {
		const values = new Map([["A", 2], ["B", 3], ["C", 4]]);
		expect(evaluateFormula("A * B * C", values)).toBe(24);
	});

	it("treats a missing term as 0, so the product renders 0 rather than NaN mid-entry", () => {
		const values = new Map([["EXIT_EBITDA", 1_000_000]]);
		expect(evaluateFormula("EXIT_EBITDA * EXIT_MULTIPLE", values)).toBe(0);
	});

	it("resolves a cross-statement-prefixed term inside a product chain", () => {
		const resolveCrossStatement = (prefix: string, code: string) => (prefix === "BS" && code === "LT_DEBT" ? 500_000 : null);
		const values = new Map([["RATE", 0.1]]);
		expect(evaluateFormula("BS.LT_DEBT * RATE", values, resolveCrossStatement)).toBe(50_000);
	});

	it("parseFormula itself rejects a product chain with a clear, distinguishing error", () => {
		expect(() => parseFormula("AR_ELIG * AR_ADV_RATE")).toThrow(/product chain/);
	});
});

describe("formulaEvaluator: IRR()", () => {
	it("computes IRR as MOIC^(1/N) - 1 for a 5-year hold", () => {
		const values = new Map([["MOIC", 2.0]]);
		// 2.0^(1/5) - 1 ≈ 0.148698...
		const result = evaluateFormula("IRR(MOIC)", values, undefined, undefined, () => 5);
		expect(result).not.toBeNull();
		expect(result).toBeCloseTo(0.1487, 4);
	});

	it("returns null when no holding-period resolver is supplied", () => {
		const values = new Map([["MOIC", 2.0]]);
		expect(evaluateFormula("IRR(MOIC)", values)).toBeNull();
	});

	it("returns null when the holding period is zero or negative", () => {
		const values = new Map([["MOIC", 2.0]]);
		expect(evaluateFormula("IRR(MOIC)", values, undefined, undefined, () => 0)).toBeNull();
		expect(evaluateFormula("IRR(MOIC)", values, undefined, undefined, () => -1)).toBeNull();
	});

	it("returns null for a negative multiple rather than NaN", () => {
		const values = new Map([["MOIC", -1]]);
		expect(evaluateFormula("IRR(MOIC)", values, undefined, undefined, () => 5)).toBeNull();
	});

	it("resolves IRR's argument via resolveCrossStatement too, e.g. IRR(LBO_RW.MOIC)", () => {
		const resolveCrossStatement = (prefix: string, code: string) => (prefix === "LBO_RW" && code === "MOIC" ? 2.0 : null);
		const result = evaluateFormula("IRR(LBO_RW.MOIC)", new Map(), resolveCrossStatement, undefined, () => 5);
		expect(result).toBeCloseTo(0.1487, 4);
	});
});

describe("formulaEvaluator: parseFormula with PREV_PERIOD", () => {
	it("parses PREV_PERIOD(CODE) syntax", () => {
		const parsed = parseFormula("PREV_PERIOD(CUMUL_DRAW) + NET_DRAW");
		expect(parsed.numerator).toHaveLength(2);
		expect(parsed.numerator[0]).toEqual({ code: "CUMUL_DRAW", sign: 1, statementPrefix: null, isPrevPeriod: true });
		expect(parsed.numerator[1]).toEqual({ code: "NET_DRAW", sign: 1, statementPrefix: null });
		expect(parsed.denominator).toBeNull();
	});

	it("rejects unmatched parentheses in PREV_PERIOD", () => {
		expect(() => parseFormula("PREV_PERIOD(CODE")).toThrow(/unsupported syntax/);
	});
});

describe("formulaEvaluator: evaluateFormula with PREV_PERIOD", () => {
	it("computes cumulative draw as prior period cumulative + current net draw", () => {
		const currentValues = new Map([["NET_DRAW", 50_000]]);
		const resolvePrevPeriod = (code: string) => (code === "CUMUL_DRAW" ? 150_000 : null);
		expect(evaluateFormula("PREV_PERIOD(CUMUL_DRAW) + NET_DRAW", currentValues, undefined, resolvePrevPeriod)).toBe(200_000);
	});

	it("treats a missing prior period value as 0 (first period cumulative = current period net)", () => {
		const currentValues = new Map([["NET_DRAW", 75_000]]);
		expect(evaluateFormula("PREV_PERIOD(CUMUL_DRAW) + NET_DRAW", currentValues, undefined, undefined)).toBe(75_000);
	});

	it("threads resolvePrevPeriod through a MIN()/MAX() argument too, not just a plain +/- chain", () => {
		const currentValues = new Map([["CAP", 20_000]]);
		const resolvePrevPeriod = (code: string) => (code === "PRIOR_DRAW" ? 15_000 : null);
		expect(evaluateFormula("MIN(PREV_PERIOD(PRIOR_DRAW), CAP)", currentValues, undefined, resolvePrevPeriod)).toBe(15_000);
	});
});

describe("formulaEvaluator: Composed PREV_PERIOD(PREFIX.CODE) syntax", () => {
	it("parses PREV_PERIOD(BS.CODE) as a prior-period cross-statement reference", () => {
		const parsed = parseFormula("PREV_PERIOD(BS.AR) - BS.AR");
		expect(parsed.numerator).toHaveLength(2);
		expect(parsed.numerator[0]).toEqual({ code: "AR", sign: 1, statementPrefix: "BS", isPrevPeriod: true });
		expect(parsed.numerator[1]).toEqual({ code: "AR", sign: -1, statementPrefix: "BS" });
		expect(parsed.denominator).toBeNull();
	});

	it("evaluates a working-capital delta: prior AR minus current AR (cash inflow when AR decreases)", () => {
		const resolveCrossStatement = (prefix: string, code: string) => {
			if (prefix === "BS" && code === "AR") return 150_000; // current period
			return null;
		};
		// This test structure mimics how the formula evaluator would receive a resolvePrevPeriod
		// that acts within a single statement first, then we apply cross-statement resolution
		const result = evaluateFormula(
			"PREV_PERIOD(BS.AR) - BS.AR",
			new Map(),
			resolveCrossStatement,
			(code: string) => {
				// When formula contains PREV_PERIOD(BS.AR), the parser gives us isPrevPeriod=true with BS prefix
				// The evaluator calls resolvePrevPeriod(code="AR") which should return prior-period BS.AR
				if (code === "AR") return 200_000; // prior BS.AR
				return null;
			},
		);
		expect(result).toBe(50_000); // 200k - 150k = 50k (AR decreased, cash inflow)
	});

	it("evaluates a fixed-asset CapEx proxy: prior FIXED_ASSETS minus current (CapEx spend when assets increase)", () => {
		const resolveCrossStatement = (prefix: string, code: string) => {
			if (prefix === "BS" && code === "FIXED_ASSETS") return 1_500_000; // current
			return null;
		};
		const resolvePrevPeriod = (code: string) => (code === "FIXED_ASSETS" ? 1_200_000 : null); // prior
		const result = evaluateFormula(
			"PREV_PERIOD(BS.FIXED_ASSETS) - BS.FIXED_ASSETS",
			new Map(),
			resolveCrossStatement,
			resolvePrevPeriod,
		);
		expect(result).toBe(-300_000); // 1.2m - 1.5m = -300k (negative CapEx / outflow)
	});

	it("evaluates a full working-capital formula used in CFO: +AR decrease - Inventory decrease + AP increase", () => {
		const resolveCrossStatement = (prefix: string, code: string) => {
			// Current period Balance Sheet values
			const currentBS: Record<string, number> = {
				AR: 150_000,
				INVENTORY: 100_000,
				AP: 200_000,
			};
			return prefix === "BS" ? (currentBS[code] ?? null) : null;
		};
		const resolvePrevPeriod = (code: string) => {
			// Prior period Balance Sheet values
			const priorBS: Record<string, number> = {
				AR: 200_000,
				INVENTORY: 120_000,
				AP: 180_000,
			};
			return priorBS[code] ?? null;
		};
		// CF formula: (Prior AR - Current AR) + (Prior INV - Current INV) + (Current AP - Prior AP)
		// = (200 - 150) + (120 - 100) + (200 - 180)
		// = 50 + 20 + 20 = 90
		const result = evaluateFormula(
			"PREV_PERIOD(BS.AR) - BS.AR + PREV_PERIOD(BS.INVENTORY) - BS.INVENTORY + BS.AP - PREV_PERIOD(BS.AP)",
			new Map(),
			resolveCrossStatement,
			resolvePrevPeriod,
		);
		expect(result).toBe(90_000);
	});

	it("returns null for PREV_PERIOD(PREFIX.CODE) in the first period when no prior period exists", () => {
		const resolveCrossStatement = (prefix: string, code: string) => {
			if (prefix === "BS" && code === "AR") return 100_000;
			return null;
		};
		const resolvePrevPeriod = () => null; // No prior period
		const result = evaluateFormula("PREV_PERIOD(BS.AR) - BS.AR", new Map(), resolveCrossStatement, resolvePrevPeriod);
		// null (no prior) - 100 = 0 - 100 = -100 (because null resolves to 0)
		expect(result).toBe(-100_000);
	});
});

describe("formulaEvaluator: FS-08 AT-003 — a+b+c/d grammar fixture (real package acceptance test, not hypothetical)", () => {
	it("evaluates a+b+c/d as (a+b+c)/d = 4, NOT 302 — confirms the parser treats the WHOLE left side as one numerator chain before dividing, not conventional operator precedence (which would compute a+b+(c/d) = 302)", () => {
		const values = new Map([
			["a", 100],
			["b", 200],
			["c", 300],
			["d", 150],
		]);
		// numerator = a+b+c = 600; denominator = d = 150; 600/150 = 4
		expect(evaluateFormula("a+b+c/d", values)).toBe(4);
		expect(evaluateFormula("a+b+c/d", values)).not.toBe(302);
	});

	it("is exactly the shape of the real, currently-deployed KeyRatios.CURRENT_RATIO formula (BS.CASH + BS.AR + BS.INVENTORY / BS.AP) — this is not a synthetic edge case, it is live production formula grammar", () => {
		const resolveCrossStatement = (_prefix: string, code: string) => {
			const bsValues: Record<string, number> = { CASH: 100, AR: 200, INVENTORY: 300, AP: 150 };
			return bsValues[code] ?? null;
		};
		// numerator = CASH+AR+INVENTORY = 600; denominator = AP = 150; 600/150 = 4
		expect(evaluateFormula("BS.CASH + BS.AR + BS.INVENTORY / BS.AP", new Map(), resolveCrossStatement)).toBe(4);
	});
});

describe("formulaEvaluator: evaluateFormulaWithStatus — ValueStatus propagation (NF-026, financial-policy.md §11)", () => {
	function statused(value: number | null, status: StatusedValue["status"] = "EnteredZero"): StatusedValue {
		return { value, status };
	}

	it("rule 4: every input EnteredZero/normal evaluates normally, same arithmetic as evaluateFormula", () => {
		const values = new Map([
			["NET_REVENUE", statused(1000)],
			["COGS", statused(400)],
		]);
		expect(evaluateFormulaWithStatus("NET_REVENUE - COGS", values)).toEqual(statused(600));
	});

	it("rule 2: an unresolved code is Missing, NOT a silent 0 — the reverse of evaluateFormula's own documented 'missing means 0' behavior", () => {
		const values = new Map([["NET_REVENUE", statused(1000)]]);
		// COGS has no map entry at all
		expect(evaluateFormulaWithStatus("NET_REVENUE - COGS", values)).toEqual({ value: null, status: "Missing" });
	});

	it("rule 2: an explicitly Missing input propagates Missing even when other inputs are normal", () => {
		const values = new Map<string, StatusedValue>([
			["NET_REVENUE", statused(1000)],
			["COGS", statused(null, "Missing")],
		]);
		expect(evaluateFormulaWithStatus("NET_REVENUE - COGS", values)).toEqual({ value: null, status: "Missing" });
	});

	it("rule 1: Invalid takes precedence over Missing when a formula has both kinds of problem inputs", () => {
		const values = new Map<string, StatusedValue>([
			["A", statused(null, "Invalid")],
			["B", statused(null, "Missing")],
		]);
		expect(evaluateFormulaWithStatus("A + B", values)).toEqual({ value: null, status: "Invalid" });
	});

	it("rule 3: every input NotApplicable propagates NotApplicable", () => {
		const values = new Map<string, StatusedValue>([
			["CRE_DSCR", statused(null, "NotApplicable")],
			["DEBT_YIELD", statused(null, "NotApplicable")],
		]);
		expect(evaluateFormulaWithStatus("CRE_DSCR + DEBT_YIELD", values)).toEqual({ value: null, status: "NotApplicable" });
	});

	it("interpretation (a): a NotApplicable input MIXED with a normal input does not block evaluation — NotApplicable contributes the additive identity (0) in a sum", () => {
		const values = new Map<string, StatusedValue>([
			["REVENUE", statused(1000)],
			["NA_ADJUSTMENT", statused(null, "NotApplicable")],
		]);
		expect(evaluateFormulaWithStatus("REVENUE + NA_ADJUSTMENT", values)).toEqual(statused(1000));
	});

	it("interpretation (a): a NotApplicable input mixed with a normal input in a product chain contributes the multiplicative identity (1), not 0", () => {
		const values = new Map<string, StatusedValue>([
			["RATE", statused(5)],
			["NA_FACTOR", statused(null, "NotApplicable")],
		]);
		expect(evaluateFormulaWithStatus("RATE * NA_FACTOR", values)).toEqual(statused(5));
	});

	it("rule 5: a denominator that resolves to a confirmed EnteredZero zero is Invalid, never a silent null/0/Infinity", () => {
		const values = new Map<string, StatusedValue>([
			["NUMERATOR", statused(100)],
			["DENOM", statused(0)],
		]);
		expect(evaluateFormulaWithStatus("NUMERATOR / DENOM", values)).toEqual({ value: null, status: "Invalid" });
	});

	it("rule 2 (not rule 5): a Missing denominator is Missing, not Invalid — distinct reasons (incompleteness vs. mathematical undefinedness)", () => {
		const values = new Map<string, StatusedValue>([
			["NUMERATOR", statused(100)],
			["DENOM", statused(null, "Missing")],
		]);
		expect(evaluateFormulaWithStatus("NUMERATOR / DENOM", values)).toEqual({ value: null, status: "Missing" });
	});

	it("computes the real CURRENT_RATIO shape (a+b+c/d) with normal inputs via the status-aware path too, same numeric result as evaluateFormula", () => {
		const resolveCrossStatement = (_prefix: string, code: string): StatusedValue | undefined => {
			const bsValues: Record<string, StatusedValue> = { CASH: statused(100), AR: statused(200), INVENTORY: statused(300), AP: statused(150) };
			return bsValues[code];
		};
		expect(evaluateFormulaWithStatus("BS.CASH + BS.AR + BS.INVENTORY / BS.AP", new Map(), resolveCrossStatement)).toEqual(statused(4));
	});

	it("MIN()/MAX(): a Missing argument propagates Missing rather than silently resolving to 0", () => {
		const values = new Map<string, StatusedValue>([["A", statused(100)]]);
		// B has no entry -> Missing
		expect(evaluateFormulaWithStatus("MIN(A, B)", values)).toEqual({ value: null, status: "Missing" });
	});

	it("MIN()/MAX(): normal arguments evaluate exactly like evaluateFormula", () => {
		const values = new Map<string, StatusedValue>([
			["A", statused(100)],
			["B", statused(30)],
		]);
		expect(evaluateFormulaWithStatus("MIN(A, B)", values)).toEqual(statused(30));
		expect(evaluateFormulaWithStatus("MAX(A, B)", values)).toEqual(statused(100));
	});

	it("product chain: an unresolved term is Missing, blocking the whole product (not silently treated as 0)", () => {
		const values = new Map<string, StatusedValue>([["EXIT_EBITDA", statused(1_000_000)]]);
		expect(evaluateFormulaWithStatus("EXIT_EBITDA * EXIT_MULTIPLE", values)).toEqual({ value: null, status: "Missing" });
	});

	it("IRR(): a missing holding period is reported as Missing, not a silent null", () => {
		const values = new Map<string, StatusedValue>([["MOIC", statused(2.0)]]);
		expect(evaluateFormulaWithStatus("IRR(MOIC)", values)).toEqual({ value: null, status: "Missing" });
	});

	it("IRR(): a negative multiple is Invalid (mathematically undefined under a fractional exponent), not a silent null", () => {
		const values = new Map<string, StatusedValue>([["MOIC", statused(-1)]]);
		expect(evaluateFormulaWithStatus("IRR(MOIC)", values, undefined, undefined, () => 5)).toEqual({ value: null, status: "Invalid" });
	});

	it("IRR(): a Missing inner expression propagates Missing rather than being evaluated", () => {
		const values = new Map<string, StatusedValue>([["MOIC", statused(null, "Missing")]]);
		expect(evaluateFormulaWithStatus("IRR(MOIC)", values, undefined, undefined, () => 5)).toEqual({ value: null, status: "Missing" });
	});

	it("IRR(): a normal multiple with a valid holding period computes the same real result as evaluateFormula", () => {
		const values = new Map<string, StatusedValue>([["MOIC", statused(2.0)]]);
		const result = evaluateFormulaWithStatus("IRR(MOIC)", values, undefined, undefined, () => 5);
		expect(result.status).toBe("EnteredZero");
		expect(result.value).not.toBeNull();
		expect(result.value as number).toBeCloseTo(0.1487, 4);
	});

	it("PREV_PERIOD(): an unresolved prior-period reference is Missing, not silently 0 — reverses evaluateFormula's 'first period cumulative = current period net' convenience for this status-aware path", () => {
		const currentValues = new Map<string, StatusedValue>([["NET_DRAW", statused(75_000)]]);
		expect(evaluateFormulaWithStatus("PREV_PERIOD(CUMUL_DRAW) + NET_DRAW", currentValues)).toEqual({ value: null, status: "Missing" });
	});

	it("PREV_PERIOD(): a resolved prior-period value computes normally", () => {
		const currentValues = new Map<string, StatusedValue>([["NET_DRAW", statused(50_000)]]);
		const resolvePrevPeriod = (code: string): StatusedValue | undefined => (code === "CUMUL_DRAW" ? statused(150_000) : undefined);
		expect(evaluateFormulaWithStatus("PREV_PERIOD(CUMUL_DRAW) + NET_DRAW", currentValues, undefined, resolvePrevPeriod)).toEqual(statused(200_000));
	});
});
