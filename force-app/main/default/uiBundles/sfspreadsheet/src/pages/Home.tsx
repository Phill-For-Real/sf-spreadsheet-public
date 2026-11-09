import { useLocation, useNavigate } from "react-router";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../components/ui/card";
import { CATEGORIES } from "../data/categoryRegistry";
import { ALL_USE_CASES } from "../data/useCases";
import type { UseCaseDefinition } from "../types/useCaseRegistry";

/**
 * Landing page: every use case (see `data/useCases.ts`), grouped by
 * business-function category (`data/categoryRegistry.ts`) into one
 * plain section per category, all shown in full on load — no collapse
 * step before a user can see and select a tile. Clicking a use-case tile
 * deep-links straight into that use case's workflow. A category with no
 * use cases yet shows a short placeholder instead of an empty section.
 * Adding a future use case never requires touching this file — only
 * `data/useCases.ts` and the use case's own list file.
 */
export default function HomePage() {
	const navigate = useNavigate();
	const location = useLocation();

	// Preserve the current query string (notably ?mock=1) while merging in
	// the use case's own deep-link params.
	const goToUseCase = (useCase: UseCaseDefinition) => {
		const search = new URLSearchParams(location.search);
		for (const [key, value] of Object.entries(useCase.params)) {
			search.set(key, value);
		}
		navigate({ pathname: useCase.path, search: search.toString() });
	};

	return (
		<div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
			<h1 className="text-2xl font-bold mb-8">What would you like to do?</h1>
			<div className="space-y-6">
				{CATEGORIES.map((category) => {
					const useCasesInCategory = ALL_USE_CASES.filter((uc) => uc.categoryKey === category.key);

					return (
						<section key={category.key} className="border rounded-lg p-4">
							<div className="flex flex-col items-start gap-1 mb-4">
								<h2 className="text-lg font-semibold text-gray-900">{category.label}</h2>
								<p className="text-sm text-muted-foreground">{category.description}</p>
							</div>

							{useCasesInCategory.length === 0 ? (
								<p className="text-sm text-muted-foreground">No use cases yet in this category. Check back soon.</p>
							) : (
								<div className="grid gap-3 grid-cols-1 sm:grid-cols-3 lg:grid-cols-4">
									{useCasesInCategory.map((useCase) => (
										<Card
											key={useCase.key}
											size="sm"
											role="button"
											tabIndex={0}
											onClick={() => goToUseCase(useCase)}
											onKeyDown={(e) => {
												if (e.key === "Enter" || e.key === " ") goToUseCase(useCase);
											}}
											className="cursor-pointer transition-shadow hover:shadow-md"
										>
											<CardHeader>
												<useCase.icon className="size-5 text-blue-700 mb-1.5" />
												<CardTitle>{useCase.label}</CardTitle>
											</CardHeader>
											<CardContent>
												<CardDescription>{useCase.description}</CardDescription>
											</CardContent>
										</Card>
									))}
								</div>
							)}
						</section>
					);
				})}
			</div>
		</div>
	);
}
