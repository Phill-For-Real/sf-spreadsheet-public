import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog";
import type { DetailType, FinancialDetailItem, NewDetailItemInput } from "../../types/financialSpread";

interface DetailItemListLabels {
	itemNoun: string;
	detail1: string;
	detail2: string;
	detail3: string;
}

/**
 * Per-`detailType` copy for the generic `Financial_Detail_Item__c` fields —
 * the one place "generic schema, specific labels" gets resolved (see
 * Financial_Detail_Item__c's `Detail_1__c`/`Detail_2__c`/`Detail_3__c` field
 * descriptions). Add a new case here, not a new schema field, if a third
 * `DetailType` is ever introduced.
 */
const LABELS_BY_DETAIL_TYPE: Record<DetailType, DetailItemListLabels> = {
	Rent_Roll_Tenant: { itemNoun: "Tenant", detail1: "Suite", detail2: "Sq Ft", detail3: "Lease End" },
	HNW_Holding: { itemNoun: "Holding", detail1: "Sub-Type", detail2: "Location", detail3: "Acquired" },
};

function formatCurrency(value: number): string {
	return value.toLocaleString(undefined, { style: "currency", currency: "USD" });
}

interface DetailItemListProps {
	periodId: string;
	detailType: DetailType;
	targetLineItemCode: string;
	items: FinancialDetailItem[];
	onAdd: (periodId: string, input: NewDetailItemInput) => void | Promise<void>;
	onDelete: (detailItemId: string) => void | Promise<void>;
}

/**
 * Itemized add/edit/delete list for one period's Rent Roll tenants or HNW
 * holdings — the UI counterpart to `LineItemTemplateRow.isDetailAggregated`
 * (see financialGridColumnBuilder.tsx's `evaluateRowForPeriod`): the
 * aggregate summary row (e.g. REV_GPR) is read-only in the grid itself and
 * can only be changed by adding/removing rows here. One generic component
 * configured by `detailType`/`targetLineItemCode` rather than two bespoke
 * components — see `LABELS_BY_DETAIL_TYPE` above for the only
 * type-specific branch.
 *
 * Purely a controlled list view: `items` comes from the caller (loaded
 * alongside periods/values in FinancialStatementWorkbench.tsx's `loadAll`
 * effect), and `onAdd`/`onDelete` are the caller's own repository-backed
 * handlers — this component makes no repository calls itself, matching how
 * period add/delete is split between FinancialStatementWorkbench.tsx (state
 * + repository calls) and financialGridColumnBuilder.tsx's
 * `PeriodColumnHeader` (pure trigger) elsewhere in this app.
 */
export function DetailItemList({ periodId, detailType, targetLineItemCode, items, onAdd, onDelete }: DetailItemListProps) {
	const labels = LABELS_BY_DETAIL_TYPE[detailType];
	const [addOpen, setAddOpen] = useState(false);
	const [itemName, setItemName] = useState("");
	const [amount, setAmount] = useState("");
	const [detail1, setDetail1] = useState("");
	const [detail2, setDetail2] = useState("");
	const [detail3, setDetail3] = useState("");
	const [saving, setSaving] = useState(false);

	const total = items.reduce((sum, item) => sum + item.amount, 0);

	const resetForm = () => {
		setItemName("");
		setAmount("");
		setDetail1("");
		setDetail2("");
		setDetail3("");
	};

	const handleAdd = async () => {
		const parsedAmount = Number(amount);
		if (!itemName.trim() || amount.trim() === "" || Number.isNaN(parsedAmount)) return;
		setSaving(true);
		try {
			await onAdd(periodId, {
				detailType,
				targetLineItemCode,
				itemName: itemName.trim(),
				amount: parsedAmount,
				detail1: detail1.trim() || null,
				detail2: detail2.trim() || null,
				detail3: detail3.trim() || null,
			});
			setAddOpen(false);
			resetForm();
		} finally {
			setSaving(false);
		}
	};

	return (
		<div className="space-y-2 rounded-md border border-gray-200 bg-gray-50 p-3">
			<div className="flex items-center justify-between">
				<span className="text-xs font-medium text-gray-700">
					{labels.itemNoun}s ({items.length}) — Total: {formatCurrency(total)}
				</span>
				<Button variant="outline" size="sm" onClick={() => setAddOpen(true)}>
					<Plus className="size-3.5" />
					Add {labels.itemNoun}
				</Button>
			</div>

			{items.length > 0 && (
				<ul className="space-y-1">
					{items.map((item) => (
						<li key={item.detailItemId} className="flex items-center justify-between rounded border border-gray-200 bg-white px-2 py-1 text-xs">
							<div className="flex-1 truncate">
								<span className="font-medium text-gray-800">{item.itemName}</span>
								<span className="ml-2 text-gray-500">
									{[item.detail1, item.detail2, item.detail3].filter(Boolean).join(" · ")}
								</span>
							</div>
							<span className="ml-3 shrink-0 text-gray-700">{formatCurrency(item.amount)}</span>
							<button
								type="button"
								className="ml-3 shrink-0 rounded p-0.5 text-gray-400 hover:bg-red-50 hover:text-red-600"
								aria-label={`Delete ${item.itemName}`}
								title={`Delete ${item.itemName}`}
								onClick={() => void onDelete(item.detailItemId)}
							>
								<Trash2 className="size-3.5" />
							</button>
						</li>
					))}
				</ul>
			)}

			<Dialog open={addOpen} onOpenChange={setAddOpen}>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Add {labels.itemNoun.toLowerCase()}</DialogTitle>
					</DialogHeader>
					<div className="space-y-3">
						<div className="space-y-1">
							<Label htmlFor="detail-item-name">Name</Label>
							<Input id="detail-item-name" value={itemName} onChange={(e) => setItemName(e.target.value)} placeholder={`${labels.itemNoun} name`} />
						</div>
						<div className="space-y-1">
							<Label htmlFor="detail-item-amount">Amount</Label>
							<Input id="detail-item-amount" type="number" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" />
						</div>
						<div className="space-y-1">
							<Label htmlFor="detail-item-1">{labels.detail1}</Label>
							<Input id="detail-item-1" value={detail1} onChange={(e) => setDetail1(e.target.value)} />
						</div>
						<div className="space-y-1">
							<Label htmlFor="detail-item-2">{labels.detail2}</Label>
							<Input id="detail-item-2" value={detail2} onChange={(e) => setDetail2(e.target.value)} />
						</div>
						<div className="space-y-1">
							<Label htmlFor="detail-item-3">{labels.detail3}</Label>
							<Input id="detail-item-3" value={detail3} onChange={(e) => setDetail3(e.target.value)} />
						</div>
					</div>
					<DialogFooter>
						<Button variant="outline" onClick={() => setAddOpen(false)}>
							Cancel
						</Button>
						<Button onClick={() => void handleAdd()} disabled={!itemName.trim() || amount.trim() === "" || saving}>
							{saving ? "Adding…" : "Add"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	);
}
