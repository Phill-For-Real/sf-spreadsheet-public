import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { Plus } from "lucide-react";
import { Input } from "../../components/ui/input";
import { Button } from "../../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/card";
import { Checkbox } from "../../components/ui/checkbox";
import { Label } from "../../components/ui/label";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "../../components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { MockModeBanner } from "../../components/layout/MockModeBanner";
import { isMockModeActive } from "../../data/repositories/createRepository";
import { getFinancialSpreadRepository } from "../../data/repositories/createFinancialSpreadRepository";
import { MockFinancialSpreadRepository } from "../../data/repositories/MockFinancialSpreadRepository";
import { searchSubjects, type SubjectSearchResult } from "../../data/financialSpread/subjectSearchService";
import { searchMockSubjects } from "../../data/financialSpread/mockSubjectSearchService";
import { buildInitialPeriodInputs } from "./initialPeriods";
import { isKnownSubjectObject } from "../../data/financialSpread/subjectFieldResolver";
import type { SpreadSummary, SubjectRef } from "../../types/financialSpread";

type SubjectKind = "Account" | "Contact" | "Location";

/** Category options for each subject kind. */
type SpreadCategory = "Business" | "Guarantor" | "Leveraged_Buyout" | "Asset_Based_Lending" | "CRE_NOI" | "CRE_Construction_Drawdown";

const CATEGORY_DISPLAY_LABEL: Record<SpreadCategory, string> = {
	Business: "Business",
	Guarantor: "Guarantor",
	Leveraged_Buyout: "Leveraged Buyout",
	Asset_Based_Lending: "Asset-Based Lending",
	CRE_NOI: "CRE Rent Roll / NOI",
	CRE_Construction_Drawdown: "CRE Construction Drawdown",
};

/** Which categories are valid for each subject kind, and in what order they're offered — also doubles as validation for a category arriving via a deep-link query param. */
const CATEGORIES_BY_SUBJECT_KIND: Record<SubjectKind, SpreadCategory[]> = {
	Account: ["Business", "Leveraged_Buyout", "Asset_Based_Lending"],
	Contact: ["Guarantor"],
	Location: ["CRE_NOI", "CRE_Construction_Drawdown"],
};

function defaultCategoryForKind(kind: SubjectKind): SpreadCategory {
	return CATEGORIES_BY_SUBJECT_KIND[kind][0];
}

/** Parses and validates a Home-tile deep link's `?objectApiName=&category=` pair, or returns null if absent/invalid. Shared by the initial-render state (so the very first "Recent spreads" fetch is already correctly scoped, with no unscoped flash) and the deep-link effect below (which also needs the subject kind for other state). */
function parseCategoryFromDeepLink(searchParams: URLSearchParams): SpreadCategory | null {
	const objectApiName = searchParams.get("objectApiName");
	const category = searchParams.get("category");
	if (!objectApiName || !isKnownSubjectObject(objectApiName) || !category) return null;
	const kind = objectApiName as SubjectKind;
	return (CATEGORIES_BY_SUBJECT_KIND[kind] as string[]).includes(category) ? (category as SpreadCategory) : null;
}

/**
 * Entry point for financial spreading: search for the subject being
 * underwritten (an Account for a business spread, a Contact for a
 * guarantor spread, a Location for CRE spreads) and list their existing spreads,
 * with a "New Spread" action. Mirrors the spreadsheet workbench's own search-then-act
 * pattern rather than introducing a new UI idiom.
 *
 * Supports deep-linking via URL query parameters:
 * - ?objectApiName=Account&recordId=001... pre-selects the subject and skips search
 * - ?objectApiName=Contact&recordId=003...
 * - ?objectApiName=Location&recordId=a01...
 * - ?objectApiName=Account&category=Leveraged_Buyout (no recordId) pre-selects the
 *   subject kind and use-case category, but still requires a manual search — this is
 *   what the Home page's use-case tiles link to, since there's no specific record yet.
 *
 * This allows external navigation (e.g., a record's "Sheets" button, or a Home tile)
 * to deep-link directly into starting/continuing a spread for a specific use case.
 */
export default function FinancialSpreadListPage() {
	const navigate = useNavigate();
	const [searchParams] = useSearchParams();
	const repository = useMemo(() => getFinancialSpreadRepository(), []);
	const mockMode = isMockModeActive();

	const [subjectKind, setSubjectKind] = useState<SubjectKind>("Account");
	const [searchTerm, setSearchTerm] = useState("");
	const [searchResults, setSearchResults] = useState<SubjectSearchResult[]>([]);
	const [selectedSubject, setSelectedSubject] = useState<SubjectSearchResult | null>(null);
	const [spreads, setSpreads] = useState<SpreadSummary[]>([]);
	const [loading, setLoading] = useState(false);
	const [newSpreadOpen, setNewSpreadOpen] = useState(false);
	const [newSpreadLabel, setNewSpreadLabel] = useState("");
	const [error, setError] = useState<string | null>(null);

	// Category selection for Account and Location subjects.
	// For Account: one of Business / Leveraged_Buyout / Asset_Based_Lending
	// For Location: one of CRE_NOI / CRE_Construction_Drawdown
	// For Contact: always Guarantor (no picker shown)
	const [selectedCategory, setSelectedCategory] = useState<SpreadCategory>("Business");
	// Set by a Home-tile-style deep link (?objectApiName=&category=, no recordId) so
	// the category survives from "which use case did they click" through to the
	// subject-search step, where handleSelectSubject would otherwise reset it to the
	// generic per-kind default.
	const [categoryFromDeepLink, setCategoryFromDeepLink] = useState<SpreadCategory | null>(() => parseCategoryFromDeepLink(searchParams));

	const [recentSpreads, setRecentSpreads] = useState<SpreadSummary[]>([]);
	const [recentLoading, setRecentLoading] = useState(true);

	// Consolidation ("Consolidate Child Accounts") state for the New Spread
	// dialog — only offered for a Business (Account) spread, since rolling up
	// child accounts' financials is specifically what this feature is for;
	// a Guarantor (Contact) spread has no "child accounts" concept.
	const [consolidateChildren, setConsolidateChildren] = useState(false);
	const [childSearchTerm, setChildSearchTerm] = useState("");
	const [childCandidates, setChildCandidates] = useState<SpreadSummary[]>([]);
	const [selectedChildSpreadIds, setSelectedChildSpreadIds] = useState<string[]>([]);
	const [creatingSpread, setCreatingSpread] = useState(false);

	/** How many consecutive FY periods (ending at the current year) to auto-create for the new spread — user-chosen instead of a hardcoded 3. */
	const [yearCount, setYearCount] = useState(3);

	const loadSpreadsForSubject = useCallback(
		async (subject: SubjectRef) => {
			setLoading(true);
			setError(null);
			try {
				const result = await repository.listSpreadsForSubject(subject);
				setSpreads(result);
			} catch (err) {
				setError(err instanceof Error ? err.message : "Failed to load spreads.");
			} finally {
				setLoading(false);
			}
		},
		[repository],
	);

	// Handle deep-linking via URL query parameters.
	// objectApiName=Account&recordId=001... pre-selects that specific record (used
	// by the Account/Contact/Location "Sheets" WebLink buttons).
	// objectApiName=Account&category=Leveraged_Buyout (no recordId) pre-selects the
	// subject kind + category only, leaving the subject itself to be searched for
	// manually (used by the Home page's use-case tiles).
	useEffect(() => {
		const objectApiName = searchParams.get("objectApiName");
		const recordId = searchParams.get("recordId");
		const category = searchParams.get("category");

		if (!objectApiName || !isKnownSubjectObject(objectApiName)) return;
		const kind = objectApiName as SubjectKind;
		setSubjectKind(kind);

		if (category && (CATEGORIES_BY_SUBJECT_KIND[kind] as string[]).includes(category)) {
			setCategoryFromDeepLink(category as SpreadCategory);
			setSelectedCategory(category as SpreadCategory);
		}

		if (!recordId) return;
		const subject: SubjectRef = { objectApiName, recordId };

		// Look up the subject by Id (not by the name-search path, since
		// recordId isn't a name the search queries' "like" filters can match)
		// to get its display name without requiring the manual search step.
		let cancelled = false;
		void (async () => {
			try {
				const details = await repository.getSubjectDetails(subject);
				if (!cancelled && details) {
					setSelectedSubject({ subject, displayName: details.displayName });
					setSearchTerm(details.displayName);
					void loadSpreadsForSubject(subject);
				}
			} catch (err) {
				if (!cancelled) {
					setError(err instanceof Error ? err.message : "Failed to load pre-selected subject.");
				}
			}
		})();

		return () => {
			cancelled = true;
		};
	}, [searchParams, repository, loadSpreadsForSubject]);

	// Scoped to the Home-tile-deep-linked category when one is present, so
	// e.g. clicking the "Business" tile shows recent Business spreads only —
	// not a mix of every category in the org. Falls back to unscoped (every
	// category) when this page is reached generically, with no specific use
	// case in mind, since there's nothing to scope to in that case.
	useEffect(() => {
		let cancelled = false;
		setRecentLoading(true);
		void repository
			.listRecentSpreads(10, categoryFromDeepLink ?? undefined)
			.then((result) => {
				if (!cancelled) setRecentSpreads(result);
			})
			.finally(() => {
				if (!cancelled) setRecentLoading(false);
			});
		return () => {
			cancelled = true;
		};
	}, [repository, categoryFromDeepLink]);

	useEffect(() => {
		let cancelled = false;
		if (searchTerm.trim() === "") {
			setSearchResults([]);
			return;
		}
		const run = async () => {
			const results = mockMode
				? searchMockSubjects(repository as MockFinancialSpreadRepository, subjectKind, searchTerm)
				: await searchSubjects(subjectKind, searchTerm);
			if (!cancelled) setSearchResults(results);
		};
		void run();
		return () => {
			cancelled = true;
		};
	}, [searchTerm, subjectKind, repository, mockMode]);

	const handleSelectSubject = (result: SubjectSearchResult) => {
		setSelectedSubject(result);
		setSearchResults([]);
		setSearchTerm(result.displayName);
		// Prefer a category that arrived via a Home-tile deep link, if it's valid
		// for this subject's kind; otherwise fall back to that kind's default.
		const kind = result.subject.objectApiName as SubjectKind;
		const categories = CATEGORIES_BY_SUBJECT_KIND[kind] as SpreadCategory[] | undefined;
		if (categoryFromDeepLink && categories?.includes(categoryFromDeepLink)) {
			setSelectedCategory(categoryFromDeepLink);
		} else {
			setSelectedCategory(defaultCategoryForKind(kind));
		}
		void loadSpreadsForSubject(result.subject);
	};

	const isAccountSpread = selectedSubject?.subject.objectApiName === "Account";
	const isLocationSpread = selectedSubject?.subject.objectApiName === "Location";
	const isBusinessSpread = isAccountSpread && selectedCategory === "Business";

	// Search consolidation-child candidates as the user types in the picker,
	// mirroring the subject search's own debounce-free "search on every
	// keystroke" pattern (dataset sizes here are small enough that this is
	// fine, same reasoning as subjectSearchService.ts).
	useEffect(() => {
		if (!newSpreadOpen || !consolidateChildren) {
			setChildCandidates([]);
			return;
		}
		let cancelled = false;
		void (async () => {
			// There is no real spread ID yet (it hasn't been created), so
			// nothing needs excluding on the create flow — pass a sentinel
			// that can never match a real Id.
			const results = await repository.listConsolidationCandidates("__none__", childSearchTerm);
			if (!cancelled) setChildCandidates(results);
		})();
		return () => {
			cancelled = true;
		};
	}, [newSpreadOpen, consolidateChildren, childSearchTerm, repository]);

	const toggleChildSpread = (spreadId: string) => {
		setSelectedChildSpreadIds((prev) => (prev.includes(spreadId) ? prev.filter((id) => id !== spreadId) : [...prev, spreadId]));
	};

	const resetNewSpreadDialog = () => {
		setNewSpreadOpen(false);
		setNewSpreadLabel("");
		setConsolidateChildren(false);
		setChildSearchTerm("");
		setChildCandidates([]);
		setSelectedChildSpreadIds([]);
		setSelectedCategory("Business");
		setYearCount(3);
	};

	const handleCreateSpread = async () => {
		if (!selectedSubject) return;
		setCreatingSpread(true);
		setError(null);
		try {
			const spread = await repository.createSpread(selectedSubject.subject, {
				label: newSpreadLabel.trim() || `${selectedSubject.displayName} - ${selectedCategory} Spread`,
				statementCategory: selectedCategory,
			});
			// Auto-create yearCount periods (consecutive FY, ending at the current
			// year) so the workbench has something to compare/project from
			// immediately, without a separate manual "Add Period" step for the
			// very first periods. Additional periods remain manual. Sequential
			// awaits (not Promise.all) keep sequence/creation order deterministic.
			for (const periodInput of buildInitialPeriodInputs(yearCount)) {
				await repository.createPeriod(spread.spreadId, periodInput);
			}

			if (consolidateChildren && selectedChildSpreadIds.length > 0) {
				await repository.consolidateSpread(spread.spreadId, selectedChildSpreadIds);
			}

			resetNewSpreadDialog();
			navigate(`/financial-spreading/${spread.spreadId}${mockMode ? "?mock=1" : ""}`);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Failed to create spread.");
		} finally {
			setCreatingSpread(false);
		}
	};

	return (
		<div className="flex min-h-[calc(100vh-4rem)] flex-col">
			{mockMode && <MockModeBanner />}
			<div className="mx-auto w-full max-w-3xl px-4 py-6">
				<h1 className="mb-4 text-xl font-semibold text-gray-900">Financial Spreading</h1>
				{categoryFromDeepLink && (
					<div className="mb-4 rounded-md border border-blue-200 bg-blue-50 px-4 py-2 text-sm text-blue-800">
						Starting a new <strong>{CATEGORY_DISPLAY_LABEL[categoryFromDeepLink]}</strong> spread — search below for the{" "}
						{subjectKind === "Account" ? "business" : subjectKind === "Contact" ? "guarantor" : "property"}.
					</div>
				)}

				<Card>
					<CardHeader>
						<CardTitle className="text-sm font-semibold">Recent spreads</CardTitle>
					</CardHeader>
					<CardContent>
						{recentLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
						{!recentLoading && recentSpreads.length === 0 && (
							<p className="text-sm text-muted-foreground">No spreads yet. Search below to start one.</p>
						)}
						{!recentLoading && recentSpreads.length > 0 && (
							<ul className="divide-y">
								{recentSpreads.map((spread) => (
									<li key={spread.spreadId}>
										<button
											type="button"
											className="flex w-full items-center justify-between py-2 text-left text-sm hover:bg-accent"
											onClick={() => navigate(`/financial-spreading/${spread.spreadId}${mockMode ? "?mock=1" : ""}`)}
										>
											<span>
												{spread.label}
												{spread.isConsolidated && (
													<span className="ml-2 rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-800">Consolidated</span>
												)}
											</span>
											<span className="text-muted-foreground">{spread.status}</span>
										</button>
									</li>
								))}
							</ul>
						)}
					</CardContent>
				</Card>

				<Card className="mt-4">
					<CardHeader>
						<CardTitle className="text-sm font-semibold">Find a subject to spread</CardTitle>
					</CardHeader>
					<CardContent className="space-y-3">
						<div className="flex gap-2">
							<Select value={subjectKind} onValueChange={(v) => setSubjectKind(v as SubjectKind)}>
								<SelectTrigger className="w-44">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="Account">Account</SelectItem>
									<SelectItem value="Contact">Contact</SelectItem>
									<SelectItem value="Location">Location</SelectItem>
								</SelectContent>
							</Select>
							<Input
								value={searchTerm}
								onChange={(e) => {
									setSearchTerm(e.target.value);
									setSelectedSubject(null);
									setSpreads([]);
								}}
								placeholder={
									subjectKind === "Account"
										? "Search accounts by name…"
										: subjectKind === "Contact"
											? "Search contacts by name…"
											: "Search locations by name…"
								}
								className="flex-1"
							/>
						</div>

						{searchResults.length > 0 && (
							<ul className="divide-y rounded-md border">
								{searchResults.map((result) => (
									<li key={result.subject.recordId}>
										<button
											type="button"
											className="w-full px-3 py-2 text-left text-sm hover:bg-accent"
											onClick={() => handleSelectSubject(result)}
										>
											{result.displayName}
										</button>
									</li>
								))}
							</ul>
						)}
					</CardContent>
				</Card>

				{selectedSubject && (
					<Card className="mt-4">
						<CardHeader className="flex flex-row items-center justify-between space-y-0">
							<CardTitle className="text-sm font-semibold">Spreads for {selectedSubject.displayName}</CardTitle>
							<Button size="sm" onClick={() => setNewSpreadOpen(true)}>
								<Plus className="size-4" />
								New Spread
							</Button>
						</CardHeader>
						<CardContent>
							{loading && <p className="text-sm text-muted-foreground">Loading…</p>}
							{error && <p className="text-sm text-red-700">{error}</p>}
							{!loading && !error && spreads.length === 0 && (
								<p className="text-sm text-muted-foreground">No spreads yet for this subject.</p>
							)}
							{!loading && !error && spreads.length > 0 && (
								<ul className="divide-y">
									{spreads.map((spread) => (
										<li key={spread.spreadId}>
											<button
												type="button"
												className="flex w-full items-center justify-between py-2 text-left text-sm hover:bg-accent"
												onClick={() => navigate(`/financial-spreading/${spread.spreadId}${mockMode ? "?mock=1" : ""}`)}
											>
												<span>
												{spread.label}
												{spread.isConsolidated && (
													<span className="ml-2 rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-800">Consolidated</span>
												)}
											</span>
												<span className="text-muted-foreground">{spread.status}</span>
											</button>
										</li>
									))}
								</ul>
							)}
						</CardContent>
					</Card>
				)}
			</div>

			<Dialog open={newSpreadOpen} onOpenChange={(open) => (open ? setNewSpreadOpen(true) : resetNewSpreadDialog())}>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>New financial spread</DialogTitle>
						<DialogDescription>Creates a new spread for {selectedSubject?.displayName}.</DialogDescription>
					</DialogHeader>
					<Input
						value={newSpreadLabel}
						onChange={(e) => setNewSpreadLabel(e.target.value)}
						placeholder="Spread label (optional)"
					/>

					<div className="space-y-2">
						<Label htmlFor="year-count" className="text-sm font-medium">
							Number of years
						</Label>
						<Select value={String(yearCount)} onValueChange={(v) => setYearCount(Number(v))}>
							<SelectTrigger id="year-count">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{[1, 2, 3, 4, 5].map((count) => (
									<SelectItem key={count} value={String(count)}>
										{count} {count === 1 ? "year" : "years"}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>

					{(isAccountSpread || isLocationSpread) && (
						<div className="space-y-2">
							<Label htmlFor="spread-category" className="text-sm font-medium">
								{isAccountSpread ? "Spread Type" : "CRE Use Case"}
							</Label>
							<Select value={selectedCategory} onValueChange={(v) => setSelectedCategory(v as SpreadCategory)}>
								<SelectTrigger id="spread-category">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									{isAccountSpread && (
										<>
											<SelectItem value="Business">Business</SelectItem>
											<SelectItem value="Leveraged_Buyout">Leveraged Buyout (LBO)</SelectItem>
											<SelectItem value="Asset_Based_Lending">Asset-Based Lending (ABL)</SelectItem>
										</>
									)}
									{isLocationSpread && (
										<>
											<SelectItem value="CRE_NOI">CRE Rent Roll / NOI</SelectItem>
											<SelectItem value="CRE_Construction_Drawdown">CRE Construction Drawdown</SelectItem>
										</>
									)}
								</SelectContent>
							</Select>
						</div>
					)}

					{isBusinessSpread && (
						<div className="space-y-3 rounded-md border p-3">
							<div className="flex items-center gap-2">
								<Checkbox
									id="consolidate-children"
									checked={consolidateChildren}
									onCheckedChange={(checked) => setConsolidateChildren(checked === true)}
								/>
								<Label htmlFor="consolidate-children" className="text-sm font-normal">
									Consolidate Child Accounts
								</Label>
							</div>

							{consolidateChildren && (
								<div className="space-y-2">
									<p className="text-xs text-muted-foreground">
										Select the child account spreads whose financials should be summed into this new parent spread. You
										can add more later from the workbench.
									</p>
									<Input
										value={childSearchTerm}
										onChange={(e) => setChildSearchTerm(e.target.value)}
										placeholder="Search business spreads to include…"
									/>
									<ul className="max-h-40 divide-y overflow-y-auto rounded-md border" role="list" aria-label="Child spread candidates">
										{childCandidates.length === 0 && (
											<li className="px-3 py-2 text-xs text-muted-foreground">No matching business spreads found.</li>
										)}
										{childCandidates.map((candidate) => (
											<li key={candidate.spreadId} className="flex items-center gap-2 px-3 py-2">
												<Checkbox
													id={`child-${candidate.spreadId}`}
													checked={selectedChildSpreadIds.includes(candidate.spreadId)}
													onCheckedChange={() => toggleChildSpread(candidate.spreadId)}
												/>
												<Label htmlFor={`child-${candidate.spreadId}`} className="text-sm font-normal">
													{candidate.label}
												</Label>
											</li>
										))}
									</ul>
									<p className="text-xs text-muted-foreground">{selectedChildSpreadIds.length} selected</p>
								</div>
							)}
						</div>
					)}

					{error && <p className="text-sm text-red-700">{error}</p>}

					<DialogFooter>
						<Button variant="outline" onClick={resetNewSpreadDialog}>
							Cancel
						</Button>
						<Button onClick={() => void handleCreateSpread()} disabled={creatingSpread}>
							{creatingSpread ? "Creating…" : "Create"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	);
}
