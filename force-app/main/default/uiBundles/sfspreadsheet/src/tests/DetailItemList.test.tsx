import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { DetailItemList } from "../components/financialSpreads/DetailItemList";
import { useDraftStore } from "../editing/draftStore";
import { DETAIL_ITEM_OBJECT } from "../editing/detailItemSaveCoordinator";
import type { FinancialDetailItem } from "../types/financialSpread";

function tenant(detailItemId: string, itemName: string, amount: number): FinancialDetailItem {
	return {
		detailItemId,
		periodId: "period-1",
		detailType: "Rent_Roll_Tenant",
		targetLineItemCode: "REV_GPR",
		itemName,
		amount,
		detail1: "Suite 100",
		detail2: "5,000 sq ft",
		detail3: "2028-12-31",
	};
}

function resetStore() {
	useDraftStore.setState({
		records: new Map(),
		fieldMetadata: new Map(),
		drafts: new Map(),
		rowStatus: new Map(),
		undoStack: [],
		redoStack: [],
	});
}

describe("DetailItemList", () => {
	it("renders without crashing for Rent_Roll_Tenant with real items and a trailing blank row", () => {
		resetStore();
		const items = [tenant("a3Z001", "Acme Retail LLC", 120_000)];

		render(
			<DetailItemList targetPeriodId="period-1" getPeriodLabel={() => "FY2026"} detailType="Rent_Roll_Tenant" targetLineItemCode="REV_GPR" items={items} onDelete={vi.fn()} onItemsSaved={vi.fn()} />,
		);

		expect(screen.getByText(/Tenants \(1\)/)).toBeInTheDocument();
		expect(screen.getByText(/\$120,000/)).toBeInTheDocument();
	});

	it("renders without crashing for HNW_Holding with no items yet", () => {
		resetStore();

		render(<DetailItemList targetPeriodId="period-1" getPeriodLabel={() => "FY2026"} detailType="HNW_Holding" targetLineItemCode="PFS_REAL_ESTATE" items={[]} onDelete={vi.fn()} onItemsSaved={vi.fn()} />);

		expect(screen.getByText(/Holdings \(0\)/)).toBeInTheDocument();
	});

	it("shows the correct total across multiple items", () => {
		resetStore();
		const items = [tenant("a3Z001", "Tenant A", 100_000), tenant("a3Z002", "Tenant B", 200_000)];

		render(
			<DetailItemList targetPeriodId="period-1" getPeriodLabel={() => "FY2026"} detailType="Rent_Roll_Tenant" targetLineItemCode="REV_GPR" items={items} onDelete={vi.fn()} onItemsSaved={vi.fn()} />,
		);

		expect(screen.getByText(/Total: \$300,000/)).toBeInTheDocument();
	});

	it("seeds draftStore with a real baseline record per real item, so each cell's valueGetter has something to read — regression guard for the grid rendering every cell blank", () => {
		resetStore();
		const items = [tenant("a3Z001", "Acme Retail LLC", 120_000)];

		render(
			<DetailItemList targetPeriodId="period-1" getPeriodLabel={() => "FY2026"} detailType="Rent_Roll_Tenant" targetLineItemCode="REV_GPR" items={items} onDelete={vi.fn()} onItemsSaved={vi.fn()} />,
		);

		const nameCell = useDraftStore.getState().getCellValue({ objectApiName: DETAIL_ITEM_OBJECT, recordId: "a3Z001", fieldApiName: "Item_Name__c" });
		const amountCell = useDraftStore.getState().getCellValue({ objectApiName: DETAIL_ITEM_OBJECT, recordId: "a3Z001", fieldApiName: "Amount__c" });
		expect(nameCell.value).toBe("Acme Retail LLC");
		expect(amountCell.value).toBe(120_000);
	});

	it("re-rendering with the same (unchanged) items prop does not revert a value draftStore has already advanced past the prop — regression guard for the save-then-stale-prop-reseed bug", () => {
		resetStore();
		const items = [tenant("a3Z001", "Acme Retail LLC", 120_000)];

		const { rerender } = render(
			<DetailItemList targetPeriodId="period-1" getPeriodLabel={() => "FY2026"} detailType="Rent_Roll_Tenant" targetLineItemCode="REV_GPR" items={items} onDelete={vi.fn()} onItemsSaved={vi.fn()} />,
		);

		// Simulate what saveDetailItemChanges' applySuccessfulUpdate does on a
		// successful save: advance the baseline directly in draftStore, ahead
		// of whatever the (now-stale) `items` prop still says.
		useDraftStore.setState((state) => {
			const records = new Map(state.records);
			records.set(`${DETAIL_ITEM_OBJECT}:a3Z001`, {
				key: { objectApiName: DETAIL_ITEM_OBJECT, recordId: "a3Z001" },
				fields: { Amount__c: { value: 175_000, displayValue: "175000" } },
			});
			return { records };
		});

		// Re-render with a NEW array reference carrying the same STALE content
		// — exactly what FinancialStatementWorkbench's `itemsForPeriod.filter(...)`
		// produces on every one of its own re-renders, whether or not the
		// underlying data actually changed. This must NOT re-seed the stale
		// 120_000 back over the already-advanced 175_000.
		rerender(
			<DetailItemList targetPeriodId="period-1" getPeriodLabel={() => "FY2026"} detailType="Rent_Roll_Tenant" targetLineItemCode="REV_GPR" items={[...items]} onDelete={vi.fn()} onItemsSaved={vi.fn()} />,
		);

		const amountCell = useDraftStore.getState().getCellValue({ objectApiName: DETAIL_ITEM_OBJECT, recordId: "a3Z001", fieldApiName: "Amount__c" });
		expect(amountCell.value).toBe(175_000);
	});
});
