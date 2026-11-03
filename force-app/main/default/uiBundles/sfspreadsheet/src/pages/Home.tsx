import { useLocation, useNavigate } from "react-router";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../components/ui/card";
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "../components/ui/accordion";
import { CATEGORIES } from "../data/categoryRegistry";
import { ALL_USE_CASES } from "../data/useCases";
import type { UseCaseDefinition } from "../types/useCaseRegistry";

/**
 * Landing page: every use case (see `data/useCases.ts`), grouped by
 * business-function category (`data/categoryRegistry.ts`) into one
 * accordion section per category — each section expands to a flat tile
 * grid. Sections are independently collapsible (type="multiple"), all
 * collapsed on load. Clicking a use-case tile deep-links straight into
 * that use case's workflow — one click from an expanded section, no
 * intermediate category/app picker page. A category with no use cases
 * yet shows a short placeholder instead of an empty section. Adding a
 * future use case never requires touching this file — only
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
			<Accordion type="multiple" className="space-y-2">
				{CATEGORIES.map((category) => {
					const useCasesInCategory = ALL_USE_CASES.filter((uc) => uc.categoryKey === category.key);

					return (
						<AccordionItem key={category.key} value={category.key} className="border rounded-lg px-4">
							<AccordionTrigger className="hover:no-underline">
								<div className="flex flex-col items-start gap-1 text-left">
									<h2 className="text-lg font-semibold text-gray-900">{category.label}</h2>
									<p className="text-sm text-muted-foreground font-normal">{category.description}</p>
								</div>
							</AccordionTrigger>
							<AccordionContent>
								{useCasesInCategory.length === 0 && (
									<p className="text-sm text-muted-foreground">No use cases yet in this category. Check back soon.</p>
								)}

								<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
									{useCasesInCategory.map((useCase) => (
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
							</AccordionContent>
						</AccordionItem>
					);
				})}
			</Accordion>
		</div>
	);
}
