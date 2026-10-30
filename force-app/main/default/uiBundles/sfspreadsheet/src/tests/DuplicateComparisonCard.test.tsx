import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import DuplicateComparisonCard from "../features/duplicateRecordResolutionWorkbench/DuplicateComparisonCard";
import type { LoadedRecord } from "../types/record";

function account(recordId: string, name: string): LoadedRecord {
	return {
		key: { objectApiName: "Account", recordId },
		fields: { Name: { value: name, displayValue: name } },
	};
}

const CANDIDATE_SET = { setId: "set-1", setName: "Acme Duplicates", itemRecordIds: ["001AAA", "001BBB"] };
const RECORDS = [account("001AAA", "Acme Corporation"), account("001BBB", "Acme Corp")];

describe("DuplicateComparisonCard: Apply Preferred Values button", () => {
	it("is disabled when no survivor has been chosen, even with preferences set", () => {
		render(
			<DuplicateComparisonCard
				candidateSet={CANDIDATE_SET}
				records={RECORDS}
				preferences={{ Name: "001AAA" }}
				onPreferenceChange={vi.fn()}
				survivorRecordId={null}
				onSurvivorChange={vi.fn()}
				onApply={vi.fn()}
				applying={false}
				applyResultMessage={null}
				onMerge={vi.fn()}
				merging={false}
				mergeResultMessage={null}
				merged={false}
			/>,
		);

		expect(screen.getByRole("button", { name: /Apply Preferred Values/ })).toBeDisabled();
	});

	it("is disabled when a survivor is chosen but no preferences are set", () => {
		render(
			<DuplicateComparisonCard
				candidateSet={CANDIDATE_SET}
				records={RECORDS}
				preferences={{}}
				onPreferenceChange={vi.fn()}
				survivorRecordId="001AAA"
				onSurvivorChange={vi.fn()}
				onApply={vi.fn()}
				applying={false}
				applyResultMessage={null}
				onMerge={vi.fn()}
				merging={false}
				mergeResultMessage={null}
				merged={false}
			/>,
		);

		expect(screen.getByRole("button", { name: /Apply Preferred Values/ })).toBeDisabled();
	});

	it("is enabled once both a survivor is chosen and at least one preference is set", () => {
		render(
			<DuplicateComparisonCard
				candidateSet={CANDIDATE_SET}
				records={RECORDS}
				preferences={{ Name: "001AAA" }}
				onPreferenceChange={vi.fn()}
				survivorRecordId="001AAA"
				onSurvivorChange={vi.fn()}
				onApply={vi.fn()}
				applying={false}
				applyResultMessage={null}
				onMerge={vi.fn()}
				merging={false}
				mergeResultMessage={null}
				merged={false}
			/>,
		);

		expect(screen.getByRole("button", { name: /Apply Preferred Values/ })).toBeEnabled();
	});

	it("is disabled while an apply is already in flight, even with a survivor and preferences set", () => {
		render(
			<DuplicateComparisonCard
				candidateSet={CANDIDATE_SET}
				records={RECORDS}
				preferences={{ Name: "001AAA" }}
				onPreferenceChange={vi.fn()}
				survivorRecordId="001AAA"
				onSurvivorChange={vi.fn()}
				onApply={vi.fn()}
				applying={true}
				applyResultMessage={null}
				onMerge={vi.fn()}
				merging={false}
				mergeResultMessage={null}
				merged={false}
			/>,
		);

		expect(screen.getByRole("button", { name: /Applying…/ })).toBeDisabled();
	});
});

describe("DuplicateComparisonCard: Merge and Delete Duplicate button", () => {
	it("is disabled when no survivor has been chosen, even with no preferences required", () => {
		render(
			<DuplicateComparisonCard
				candidateSet={CANDIDATE_SET}
				records={RECORDS}
				preferences={{}}
				onPreferenceChange={vi.fn()}
				survivorRecordId={null}
				onSurvivorChange={vi.fn()}
				onApply={vi.fn()}
				applying={false}
				applyResultMessage={null}
				onMerge={vi.fn()}
				merging={false}
				mergeResultMessage={null}
				merged={false}
			/>,
		);

		expect(screen.getByRole("button", { name: /Merge and Delete Duplicate/ })).toBeDisabled();
	});

	it("is enabled once a survivor is chosen, regardless of whether preferences are set", () => {
		render(
			<DuplicateComparisonCard
				candidateSet={CANDIDATE_SET}
				records={RECORDS}
				preferences={{}}
				onPreferenceChange={vi.fn()}
				survivorRecordId="001AAA"
				onSurvivorChange={vi.fn()}
				onApply={vi.fn()}
				applying={false}
				applyResultMessage={null}
				onMerge={vi.fn()}
				merging={false}
				mergeResultMessage={null}
				merged={false}
			/>,
		);

		expect(screen.getByRole("button", { name: /Merge and Delete Duplicate/ })).toBeEnabled();
	});

	it("is disabled while a merge is already in flight", () => {
		render(
			<DuplicateComparisonCard
				candidateSet={CANDIDATE_SET}
				records={RECORDS}
				preferences={{}}
				onPreferenceChange={vi.fn()}
				survivorRecordId="001AAA"
				onSurvivorChange={vi.fn()}
				onApply={vi.fn()}
				applying={false}
				applyResultMessage={null}
				onMerge={vi.fn()}
				merging={true}
				mergeResultMessage={null}
				merged={false}
			/>,
		);

		expect(screen.getByRole("button", { name: /Merging…/ })).toBeDisabled();
	});

	it("is disabled after a merge has completed (merged state)", () => {
		render(
			<DuplicateComparisonCard
				candidateSet={CANDIDATE_SET}
				records={RECORDS}
				preferences={{}}
				onPreferenceChange={vi.fn()}
				survivorRecordId="001AAA"
				onSurvivorChange={vi.fn()}
				onApply={vi.fn()}
				applying={false}
				applyResultMessage={null}
				onMerge={vi.fn()}
				merging={false}
				mergeResultMessage={null}
				merged={true}
			/>,
		);

		// After merge, buttons should be hidden and replaced with success message
		const buttons = screen.queryAllByRole("button", { name: /Merge and Delete Duplicate|Apply Preferred Values/ });
		expect(buttons.length).toBe(0);
	});
});
