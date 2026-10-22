import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { Plus } from "lucide-react";
import { Input } from "../../components/ui/input";
import { Button } from "../../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/card";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "../../components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { isMockModeActive } from "../../data/repositories/createRepository";
import { getFinancialSpreadRepository } from "../../data/repositories/createFinancialSpreadRepository";
import { MockFinancialSpreadRepository } from "../../data/repositories/MockFinancialSpreadRepository";
import { searchSubjects, type SubjectSearchResult } from "../../data/financialSpread/subjectSearchService";
import { searchMockSubjects } from "../../data/financialSpread/mockSubjectSearchService";
import type { SpreadSummary, SubjectRef } from "../../types/financialSpread";

type SubjectKind = "Account" | "Contact";

/**
 * Entry point for financial spreading: search for the subject being
 * underwritten (an Account for a business spread, a Contact for a
 * guarantor spread) and list their existing spreads, with a "New Spread"
 * action. Mirrors the spreadsheet workbench's own search-then-act pattern
 * rather than introducing a new UI idiom.
 */
export default function FinancialSpreadListPage() {
	const navigate = useNavigate();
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

	const handleSelectSubject = (result: SubjectSearchResult) => {
		setSelectedSubject(result);
		setSearchResults([]);
		setSearchTerm(result.displayName);
		void loadSpreadsForSubject(result.subject);
	};

	const handleCreateSpread = async () => {
		if (!selectedSubject) return;
		const statementCategory = selectedSubject.subject.objectApiName === "Account" ? "Business" : "Guarantor";
		const spread = await repository.createSpread(selectedSubject.subject, {
			label: newSpreadLabel.trim() || `${selectedSubject.displayName} - ${statementCategory} Spread`,
			statementCategory,
		});
		// Auto-create one default period so the workbench has a column to type
		// into immediately, without a separate manual "Add Period" step for
		// the very first period. Additional periods remain manual.
		await repository.createPeriod(spread.spreadId, {
			label: "Current Period",
			endDate: new Date().toISOString().slice(0, 10),
			periodType: "Historical",
			sequence: 1,
		});
		setNewSpreadOpen(false);
		setNewSpreadLabel("");
		navigate(`/workbench/financial-spreads/${spread.spreadId}${mockMode ? "?mock=1" : ""}`);
	};

	return (
		<div className="flex h-full flex-col">
			<div className="mx-auto w-full max-w-3xl px-4 py-6">
				<h1 className="mb-4 text-xl font-semibold text-gray-900">Financial Spreads</h1>

				<Card>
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
									<SelectItem value="Account">Business (Account)</SelectItem>
									<SelectItem value="Contact">Guarantor (Contact)</SelectItem>
								</SelectContent>
							</Select>
							<Input
								value={searchTerm}
								onChange={(e) => {
									setSearchTerm(e.target.value);
									setSelectedSubject(null);
									setSpreads([]);
								}}
								placeholder={subjectKind === "Account" ? "Search accounts by name…" : "Search contacts by name…"}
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
												onClick={() => navigate(`/workbench/financial-spreads/${spread.spreadId}${mockMode ? "?mock=1" : ""}`)}
											>
												<span>{spread.label}</span>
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

			<Dialog open={newSpreadOpen} onOpenChange={setNewSpreadOpen}>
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
					<DialogFooter>
						<Button variant="outline" onClick={() => setNewSpreadOpen(false)}>
							Cancel
						</Button>
						<Button onClick={() => void handleCreateSpread()}>Create</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	);
}
