/**
 * Client-side deterministic computation of synthetic account health scores.
 * These are never persisted to Salesforce — they exist purely for planning/staging.
 */

/**
 * Deterministic pseudo-random generator (mulberry32) — same pattern as
 * mockAccountRecordData.ts for consistency across mock data generation.
 */
function mulberry32(seed: number): () => number {
	let a = seed;
	return function () {
		a |= 0;
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/**
 * Compute a stable synthetic health score for an Account.
 * Same Account ID always produces the same score (deterministic),
 * but different IDs produce different scores (visually varied).
 * Result is always in the range [0, 100].
 */
export function computeHealthScore(recordId: string): number {
	// Hash the recordId string into a numeric seed using a simple char-code sum approach.
	let seed = 0;
	for (let i = 0; i < recordId.length; i++) {
		seed = ((seed << 5) - seed + recordId.charCodeAt(i)) | 0;
	}

	const rand = mulberry32(seed);
	// Generate a score between 0 and 100.
	return Math.floor(rand() * 101);
}

/**
 * Risk level picklist values for the synthetic __riskLevel field.
 */
export const RISK_LEVELS = ["Low", "Medium", "High", "Critical"] as const;

/**
 * Helper to derive a default risk level from a health score.
 * Used to pre-populate __riskLevel when a record is first loaded.
 */
export function deriveRiskLevelFromScore(score: number): (typeof RISK_LEVELS)[number] {
	if (score < 40) return "Critical";
	if (score < 60) return "High";
	if (score < 80) return "Medium";
	return "Low";
}
