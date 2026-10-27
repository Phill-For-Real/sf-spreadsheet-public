import type { CategoryDefinition } from "../types/useCaseRegistry";

/**
 * The fixed set of business-function categories shown as headings on the
 * Home page (`pages/Home.tsx`), with every use case grouped under them
 * (see `data/useCases.ts`) rendered directly beneath each heading. Adding
 * a new category means adding one entry here; it's fine for a category to
 * have no use cases yet (Home shows a short placeholder instead of an
 * empty section).
 */
export const CATEGORIES: CategoryDefinition[] = [
	{
		key: "data-governance-platform-administration",
		label: "Data Governance and Platform Administration",
		description: "Govern data quality, access, and platform configuration.",
	},
	{
		key: "internal-operations-workforce-planning",
		label: "Internal Operations and Workforce Planning",
		description: "Plan headcount, capacity, and internal operating processes.",
	},
	{
		key: "finance-commercial-operations",
		label: "Finance and Commercial Operations",
		description: "Spread financials, underwrite deals, and manage commercial operations.",
	},
	{
		key: "marketing-customer-success",
		label: "Marketing and Customer Success",
		description: "Plan campaigns and manage customer success programs.",
	},
	{
		key: "customer-service-support",
		label: "Customer Service and Support",
		description: "Track and resolve customer service and support cases.",
	},
	{
		key: "sales-revenue-operations",
		label: "Sales and Revenue Operations",
		description: "Manage pipeline, forecasting, and revenue operations.",
	},
];
