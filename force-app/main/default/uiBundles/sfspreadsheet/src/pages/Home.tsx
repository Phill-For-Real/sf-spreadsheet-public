import { useLocation, useNavigate } from "react-router";
import { FileSpreadsheet, type LucideIcon } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../components/ui/card";

interface UseCaseTile {
	path: string;
	label: string;
	description: string;
	icon: LucideIcon;
}

/**
 * Every use case this app supports, as a tile on the home page. Adding a
 * new use case later means adding one entry here plus its own route in
 * routes.tsx — nothing else about this page changes.
 */
const USE_CASES: UseCaseTile[] = [
	{
		path: "/financial-spreading",
		label: "Financial Spreading",
		description: "Spread Income Statements, Balance Sheets, and Personal Financial Statements for Accounts and Contacts.",
		icon: FileSpreadsheet,
	},
];

export default function HomePage() {
	const navigate = useNavigate();
	const location = useLocation();

	// Preserve the current query string (notably ?mock=1) when navigating into
	// a use case — mirrors the former WorkbenchLayout tab switcher's behavior,
	// so mock mode isn't silently dropped by clicking a tile.
	const goToUseCase = (path: string) => navigate({ pathname: path, search: location.search });

	return (
		<div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
			<h1 className="text-2xl font-bold mb-6">What would you like to do?</h1>
			<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
				{USE_CASES.map((useCase) => (
					<Card
						key={useCase.path}
						role="button"
						tabIndex={0}
						onClick={() => goToUseCase(useCase.path)}
						onKeyDown={(e) => {
							if (e.key === "Enter" || e.key === " ") goToUseCase(useCase.path);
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
