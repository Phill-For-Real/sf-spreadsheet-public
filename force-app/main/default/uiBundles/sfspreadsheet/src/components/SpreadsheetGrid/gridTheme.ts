import { themeQuartz } from "ag-grid-community";

/**
 * AG Grid v33+ Theming API customization (not a CSS import — see
 * gridSetup.ts for module registration). Tuned toward a compact,
 * Salesforce-inspired palette without depending on Lightning base
 * components, per the design requirements.
 */
export const spreadsheetGridTheme = themeQuartz.withParams({
	accentColor: "#0176d3",
	headerBackgroundColor: "#f3f3f3",
	headerTextColor: "#3e3e3c",
	headerFontWeight: 600,
	rowHoverColor: "#f0f8ff",
	selectedRowBackgroundColor: "#eaf5fe",
	fontSize: 13,
	spacing: 6,
	borderColor: "#dddbda",
	wrapperBorderRadius: 8,
});
