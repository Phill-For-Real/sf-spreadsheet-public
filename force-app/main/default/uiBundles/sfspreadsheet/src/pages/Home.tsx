import { useLocation, useNavigate } from "react-router";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../components/ui/card";
import { CATEGORIES } from "../data/categoryRegistry";
import { ALL_USE_CASES } from "../data/useCases";
import type { UseCaseDefinition } from "../types/useCaseRegistry";

/**
 * Landing page: every use case across every app (see `data/useCases.ts`),
 * grouped by business-function category (`data/categoryRegistry.ts`) and,
 * within each category, by app (`UseCaseDefinition.appLabel`). Clicking a
 * use-case tile deep-links straight into that use case's workflow — one
 * click from Home, no intermediate category/app picker page. A category
 * with no use cases yet shows a short placeholder instead of an empty
 * section. Adding a future app or use case never requires touching this
 * file — only `data/useCases.ts` and the app's own use-case list.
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
			<div className="space-y-10">
				{CATEGORIES.map((category) => {
					const useCasesInCategory = ALL_USE_CASES.filter((uc) => uc.categoryKey === category.key);
					const appLabels = Array.from(new Set(useCasesInCategory.map((uc) => uc.appLabel)));

					return (
						<section key={category.key}>
							<h2 className="text-lg font-semibold text-gray-900">{category.label}</h2>
							<p className="text-sm text-muted-foreground mb-4">{category.description}</p>

							{useCasesInCategory.length === 0 && (
								<p className="text-sm text-muted-foreground">No use cases yet in this category. Check back soon.</p>
							)}

							{appLabels.map((appLabel) => (
								<div key={appLabel} className="mb-6 last:mb-0">
									{appLabels.length > 1 && <h3 className="text-sm font-medium text-gray-600 mb-2">{appLabel}</h3>}
									<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
										{useCasesInCategory
											.filter((uc) => uc.appLabel === appLabel)
											.map((useCase) => (
												<Card
													key={useCase.key}
													role="button"
													tabIndex={0}
													onClick={() => goToUseCase(useCase)}
													onKeyDown={(e) => {
														if (e.key === "Enter" || e.key === " ") goToUseCase(useCase);
													}}
													className="cursor-pointer transition-shadow hover:shadow-md"
												>
													<CardHeader>
														<useCase.icon className="size-6 text-blue-700 mb-2" />
														<CardTitle>{useCase.label}</CardTitle>
													</CardHeader>
													<CardContent>
														<CardDescription>{useCase.description}</CardDescription>
													</CardContent>
												</Card>
											))}
									</div>
								</div>
							))}
						</section>
					);
				})}
			</div>
		</div>
	);
}
