import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ValidationSummary } from "../components/ValidationSummary/ValidationSummary";
import type { DraftEntry } from "../editing/draftStore";

const DRAFT: DraftEntry = {
	key: { objectApiName: "Opportunity", recordId: "006000000000001AAA", fieldApiName: "Name" },
	originalValue: "Original",
	newValue: "",
	validationErrors: ["Opportunity Name is required."],
};

describe("ValidationSummary component", () => {
	it("renders nothing when there are no invalid drafts", () => {
		const { container } = render(<ValidationSummary invalidDrafts={[]} />);
		expect(container).toBeEmptyDOMElement();
	});

	it("lists each invalid field with its object, record, field, and error message", () => {
		render(<ValidationSummary invalidDrafts={[DRAFT]} />);

		expect(screen.getByText(/1 field with validation errors/)).toBeInTheDocument();
		expect(screen.getByText(/Opportunity Name is required\./)).toBeInTheDocument();
		expect(screen.getByText(/001AAA/)).toBeInTheDocument();
	});

	it("pluralizes the summary count for multiple invalid fields", () => {
		const second: DraftEntry = {
			...DRAFT,
			key: { ...DRAFT.key, fieldApiName: "Amount" },
			validationErrors: ["Amount must be a number."],
		};
		render(<ValidationSummary invalidDrafts={[DRAFT, second]} />);
		expect(screen.getByText(/2 fields with validation errors/)).toBeInTheDocument();
	});
});
