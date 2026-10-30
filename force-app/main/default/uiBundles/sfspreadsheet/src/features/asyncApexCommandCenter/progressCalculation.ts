/**
 * Computes the progress percentage for a job given the number of items processed
 * and the total number of items. Guards against division by zero and null values.
 *
 * @param processed Number of items processed (can be null or undefined)
 * @param total Total number of items (can be null or undefined)
 * @returns Progress as a percentage (0-100), or null if progress cannot be computed
 */
export function computeProgressPercent(processed: number | null | undefined, total: number | null | undefined): number | null {
	// If either value is null, undefined, or zero (total), we can't compute progress
	if (processed == null || total == null || total === 0) {
		return null;
	}

	// Ensure we don't go over 100% due to rounding or data inconsistencies
	const percent = (processed / total) * 100;
	return Math.min(Math.max(percent, 0), 100);
}
