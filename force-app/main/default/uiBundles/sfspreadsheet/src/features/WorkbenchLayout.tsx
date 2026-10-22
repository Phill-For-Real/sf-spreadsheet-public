import { Outlet, useLocation, useNavigate } from "react-router";
import { Settings, Sheet } from "lucide-react";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "../components/ui/dropdown-menu";
import { Button } from "../components/ui/button";
import { isMockModeActive } from "../data/repositories/createRepository";
import { MockModeBanner } from "../components/layout/MockModeBanner";

const OBJECT_TABS = [
	{ path: "/workbench/opportunities", label: "Opportunities" },
	{ path: "/workbench/accounts", label: "Accounts" },
	{ path: "/workbench/financial-spreads", label: "Financial Spreads" },
];

/**
 * Top-level shell for the Spreadsheet Workbench feature: application title,
 * object selector, and a settings menu, per the layout spec's "Top
 * navigation" requirements. Kept as its own nested layout (rather than
 * editing the base template's `appLayout.tsx`) so this feature's chrome
 * doesn't affect the rest of the app shell — see routes.tsx for how it's
 * registered as a parent route with Opportunities/Accounts as children.
 */
export default function WorkbenchLayout() {
	const location = useLocation();
	const navigate = useNavigate();

	return (
		<div className="flex h-[calc(100vh-4rem)] flex-col">
			{isMockModeActive() && <MockModeBanner />}
			<header className="flex items-center gap-4 border-b border-gray-200 bg-white px-4 py-2">
				<div className="flex items-center gap-2">
					<Sheet className="size-5 text-blue-700" />
					<h1 className="text-base font-semibold text-gray-900">Spreadsheet Workbench</h1>
				</div>

				<nav className="flex items-center gap-1" aria-label="Object selector">
					{OBJECT_TABS.map((tab) => (
						<Button
							key={tab.path}
							variant={location.pathname === tab.path ? "secondary" : "ghost"}
							size="sm"
							onClick={() => navigate({ pathname: tab.path, search: location.search })}
						>
							{tab.label}
						</Button>
					))}
				</nav>

				<div className="ml-auto flex items-center gap-2">
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<Button variant="ghost" size="icon" aria-label="Settings">
								<Settings className="size-4" />
							</Button>
						</DropdownMenuTrigger>
						<DropdownMenuContent align="end">
							<DropdownMenuItem disabled>Enterprise features (requires license)</DropdownMenuItem>
							<DropdownMenuItem disabled>Keyboard shortcuts</DropdownMenuItem>
						</DropdownMenuContent>
					</DropdownMenu>
				</div>
			</header>

			<div className="min-h-0 flex-1">
				<Outlet />
			</div>
		</div>
	);
}
