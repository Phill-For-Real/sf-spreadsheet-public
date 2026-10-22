/**
 * Splits an array into fixed-size chunks, preserving order.
 */
export function chunk<T>(items: T[], size: number): T[][] {
	const chunks: T[][] = [];
	for (let i = 0; i < items.length; i += size) {
		chunks.push(items.slice(i, i + size));
	}
	return chunks;
}

/**
 * Runs `task` over every item in `items` with at most `concurrency` tasks
 * in flight at once. Each GraphQL mutation request here is independent
 * (Salesforce does not guarantee several separate requests form one atomic
 * transaction — see saveCoordinator.ts), so bounding concurrency protects
 * against overwhelming the org's API limits on a large bulk save without
 * serializing every request one at a time.
 */
export async function runWithBoundedConcurrency<T, R>(
	items: T[],
	concurrency: number,
	task: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
	const results: R[] = new Array(items.length);
	let nextIndex = 0;

	async function worker(): Promise<void> {
		while (true) {
			const currentIndex = nextIndex++;
			if (currentIndex >= items.length) return;
			results[currentIndex] = await task(items[currentIndex], currentIndex);
		}
	}

	const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
	await Promise.all(workers);

	return results;
}
