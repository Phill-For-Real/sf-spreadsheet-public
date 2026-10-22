import { useCallback, useEffect, useRef, useState } from "react";
import type { RecordRepository } from "../../types/query";
import type { FieldMetadata, LoadedRecord } from "../../types/record";
import { useDraftStore } from "../../editing/draftStore";

const DEFAULT_PAGE_SIZE = 100;

export interface UseSpreadsheetDataResult {
	records: LoadedRecord[];
	fieldMetadata: FieldMetadata[];
	loading: boolean;
	loadingMore: boolean;
	error: string | null;
	hasNextPage: boolean;
	totalCount: number | undefined;
	lastRefreshedAt: Date | null;
	loadMore: () => Promise<void>;
	refresh: () => Promise<void>;
}

/**
 * Loads a server-paginated page of records for `objectApiName` plus its
 * field metadata, and feeds both into the shared draft store (the single
 * source of truth the grid and editing engine read from). Keeps AG Grid's
 * client-side virtualization (rendering only visible rows from what's
 * already loaded) entirely separate from this server-side pagination
 * (how many records have been fetched from Salesforce at all) — virtualized
 * rendering is never treated as license to fetch unbounded data.
 *
 * `refresh()` re-runs the query against the Data SDK; this never assumes
 * the SDK's query cache behaves like a live server-push subscription, so
 * callers must explicitly request a refresh to see server-side changes.
 */
export function useSpreadsheetData(
	repository: RecordRepository,
	objectApiName: string,
	pageSize: number = DEFAULT_PAGE_SIZE,
): UseSpreadsheetDataResult {
	const [records, setRecords] = useState<LoadedRecord[]>([]);
	const [fieldMetadata, setFieldMetadata] = useState<FieldMetadata[]>([]);
	const [loading, setLoading] = useState(true);
	const [loadingMore, setLoadingMore] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [hasNextPage, setHasNextPage] = useState(false);
	const [totalCount, setTotalCount] = useState<number | undefined>(undefined);
	const [lastRefreshedAt, setLastRefreshedAt] = useState<Date | null>(null);
	const cursorRef = useRef<string | undefined>(undefined);

	const loadFieldMetadata = useCallback(async () => {
		const metadata = await repository.getFieldMetadata(objectApiName);
		setFieldMetadata(metadata);
		useDraftStore.getState().setFieldMetadata(objectApiName, metadata);
	}, [repository, objectApiName]);

	const loadFirstPage = useCallback(async () => {
		setLoading(true);
		setError(null);
		try {
			await loadFieldMetadata();
			const page = await repository.loadPage({ objectApiName, fields: [], first: pageSize });
			setRecords(page.records);
			useDraftStore.getState().loadRecords(page.records);
			cursorRef.current = page.pageInfo.endCursor;
			setHasNextPage(page.pageInfo.hasNextPage);
			setTotalCount(page.totalCount);
			setLastRefreshedAt(new Date());
		} catch (err) {
			setError(err instanceof Error ? err.message : "Failed to load records.");
		} finally {
			setLoading(false);
		}
	}, [repository, objectApiName, pageSize, loadFieldMetadata]);

	const loadMore = useCallback(async () => {
		if (!hasNextPage || loadingMore) return;
		setLoadingMore(true);
		setError(null);
		try {
			const page = await repository.loadPage({
				objectApiName,
				fields: [],
				first: pageSize,
				after: cursorRef.current,
			});
			setRecords((prev) => [...prev, ...page.records]);
			useDraftStore.getState().loadRecords(page.records);
			cursorRef.current = page.pageInfo.endCursor;
			setHasNextPage(page.pageInfo.hasNextPage);
			setTotalCount(page.totalCount);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Failed to load more records.");
		} finally {
			setLoadingMore(false);
		}
	}, [repository, objectApiName, pageSize, hasNextPage, loadingMore]);

	const refresh = useCallback(async () => {
		cursorRef.current = undefined;
		await loadFirstPage();
	}, [loadFirstPage]);

	useEffect(() => {
		cursorRef.current = undefined;
		setRecords([]);
		void loadFirstPage();
		// loadFirstPage intentionally excluded: it's stable per (repository, objectApiName, pageSize),
		// which are already this effect's deps, and including it would re-run on every render.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [repository, objectApiName, pageSize]);

	return { records, fieldMetadata, loading, loadingMore, error, hasNextPage, totalCount, lastRefreshedAt, loadMore, refresh };
}
