import { Building2, HardHat, Landmark, MapPin, TrendingUp, User } from "lucide-react";
import type { UseCaseDefinition } from "../types/useCaseRegistry";

const APP_LABEL = "Financial Spreading";
const CATEGORY_KEY = "finance-commercial-operations";

/**
 * Every use case Financial Spreading supports, rendered directly on the
 * Home page under the "Finance and Commercial Operations" category heading
 * (grouped together under their own "Financial Spreading" sub-heading —
 * see `pages/Home.tsx`). Each tile deep-links into /financial-spreading
 * with its subject kind + category pre-selected — one click from Home —
 * so a user still searches for (or creates) the specific Account/Contact/
 * Location, but doesn't have to separately pick the use case again once
 * they get there. Adding a new use case later means adding one entry here.
 */
export const FINANCIAL_SPREADING_USE_CASES: UseCaseDefinition[] = [
	{
		key: "business",
		label: "Business",
		description: "Spread Income Statements, Balance Sheets, and Key Ratios for a business Account.",
		icon: Building2,
		categoryKey: CATEGORY_KEY,
		appLabel: APP_LABEL,
		path: "/financial-spreading",
		params: { objectApiName: "Account", category: "Business" },
	},
	{
		key: "guarantor",
		label: "Guarantor",
		description: "Spread a Personal Financial Statement for an individual Contact.",
		icon: User,
		categoryKey: CATEGORY_KEY,
		appLabel: APP_LABEL,
		path: "/financial-spreading",
		params: { objectApiName: "Contact", category: "Guarantor" },
	},
	{
		key: "lbo",
		label: "Leveraged Buyout",
		description: "Model a Cash Flow, Debt Schedule, and Returns Waterfall for an LBO on a business Account.",
		icon: TrendingUp,
		categoryKey: CATEGORY_KEY,
		appLabel: APP_LABEL,
		path: "/financial-spreading",
		params: { objectApiName: "Account", category: "Leveraged_Buyout" },
	},
	{
		key: "abl",
		label: "Asset-Based Lending",
		description: "Track a Borrowing Base Certificate for an asset-based lending facility on a business Account.",
		icon: Landmark,
		categoryKey: CATEGORY_KEY,
		appLabel: APP_LABEL,
		path: "/financial-spreading",
		params: { objectApiName: "Account", category: "Asset_Based_Lending" },
	},
	{
		key: "cre-noi",
		label: "CRE Rent Roll / NOI",
		description: "Underwrite rent roll, NOI, and debt-service metrics for a stabilized CRE property.",
		icon: MapPin,
		categoryKey: CATEGORY_KEY,
		appLabel: APP_LABEL,
		path: "/financial-spreading",
		params: { objectApiName: "Location", category: "CRE_NOI" },
	},
	{
		key: "cre-construction",
		label: "CRE Construction Drawdown",
		description: "Track construction-loan drawdowns and cumulative draw for a property under construction.",
		icon: HardHat,
		categoryKey: CATEGORY_KEY,
		appLabel: APP_LABEL,
		path: "/financial-spreading",
		params: { objectApiName: "Location", category: "CRE_Construction_Drawdown" },
	},
];
