import { useLocation, useNavigate } from "react-router";
import { Building2, HardHat, Landmark, type LucideIcon, MapPin, TrendingUp, User } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../components/ui/card";

interface UseCaseTile {
	key: string;
	label: string;
	description: string;
	icon: LucideIcon;
	/** objectApiName/category to pre-select on the financial-spreading search page — see that page's deep-link handling. */
	params: { objectApiName: "Account" | "Contact" | "Location"; category: string };
}

/**
 * Every use case this app supports, as a tile on the home page. Each tile
 * deep-links into /financial-spreading with its subject kind + category
 * pre-selected, so a user still searches for (or creates) the specific
 * Account/Contact/Location, but doesn't have to separately pick the use
 * case again once they get there. Adding a new use case later means adding
 * one entry here — no new route, since every use case funnels through the
 * same search page.
 */
const USE_CASES: UseCaseTile[] = [
	{
		key: "business",
		label: "Business",
		description: "Spread Income Statements, Balance Sheets, and Key Ratios for a business Account.",
		icon: Building2,
		params: { objectApiName: "Account", category: "Business" },
	},
	{
		key: "guarantor",
		label: "Guarantor",
		description: "Spread a Personal Financial Statement for an individual Contact.",
		icon: User,
		params: { objectApiName: "Contact", category: "Guarantor" },
	},
	{
		key: "lbo",
		label: "Leveraged Buyout",
		description: "Model a Cash Flow, Debt Schedule, and Returns Waterfall for an LBO on a business Account.",
		icon: TrendingUp,
		params: { objectApiName: "Account", category: "Leveraged_Buyout" },
	},
	{
		key: "abl",
		label: "Asset-Based Lending",
		description: "Track a Borrowing Base Certificate for an asset-based lending facility on a business Account.",
		icon: Landmark,
		params: { objectApiName: "Account", category: "Asset_Based_Lending" },
	},
	{
		key: "cre-noi",
		label: "CRE Rent Roll / NOI",
		description: "Underwrite rent roll, NOI, and debt-service metrics for a stabilized CRE property.",
		icon: MapPin,
		params: { objectApiName: "Location", category: "CRE_NOI" },
	},
	{
		key: "cre-construction",
		label: "CRE Construction Drawdown",
		description: "Track construction-loan drawdowns and cumulative draw for a property under construction.",
		icon: HardHat,
		params: { objectApiName: "Location", category: "CRE_Construction_Drawdown" },
	},
];

export default function HomePage() {
	const navigate = useNavigate();
	const location = useLocation();

	// Preserve the current query string (notably ?mock=1) while adding the use
	// case's own objectApiName/category params — mirrors the former
	// WorkbenchLayout tab switcher's behavior, so mock mode isn't silently
	// dropped by clicking a tile.
	const goToUseCase = (useCase: UseCaseTile) => {
		const search = new URLSearchParams(location.search);
		search.set("objectApiName", useCase.params.objectApiName);
		search.set("category", useCase.params.category);
		navigate({ pathname: "/financial-spreading", search: search.toString() });
	};

	return (
		<div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
			<h1 className="text-2xl font-bold mb-6">What would you like to do?</h1>
			<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
				{USE_CASES.map((useCase) => (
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
	);
}
