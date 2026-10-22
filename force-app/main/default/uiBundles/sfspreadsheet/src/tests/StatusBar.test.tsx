import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { StatusBar } from "../components/StatusBar/StatusBar";

describe("StatusBar component", () => {
	it("renders loaded, selected, modified, and error counts", () => {
		render(
			<StatusBar
				loadedCount={100}
				totalCount={800}
				selectedCellCount={5}
				modifiedRecordCount={2}
				errorCount={1}
				lastRefreshedAt={new Date("2026-01-01T12:00:00Z")}
				saveStatus="idle"
			/>,
		);

		expect(screen.getByText(/100 records loaded of 800/)).toBeInTheDocument();
		expect(screen.getByText(/5 cells selected/)).toBeInTheDocument();
		expect(screen.getByText(/2 records modified/)).toBeInTheDocument();
		expect(screen.getByText(/1 validation error/)).toBeInTheDocument();
	});

	it("shows 'never' when no refresh has happened yet", () => {
		render(
			<StatusBar
				loadedCount={0}
				selectedCellCount={0}
				modifiedRecordCount={0}
				errorCount={0}
				lastRefreshedAt={null}
				saveStatus="idle"
			/>,
		);
		expect(screen.getByText(/never/)).toBeInTheDocument();
	});

	it("shows a saving indicator while a save is in progress", () => {
		render(
			<StatusBar
				loadedCount={10}
				selectedCellCount={0}
				modifiedRecordCount={1}
				errorCount={0}
				lastRefreshedAt={null}
				saveStatus="saving"
			/>,
		);
		expect(screen.getByText(/Saving…/)).toBeInTheDocument();
	});

	it("shows the save error message when a save fails", () => {
		render(
			<StatusBar
				loadedCount={10}
				selectedCellCount={0}
				modifiedRecordCount={1}
				errorCount={0}
				lastRefreshedAt={null}
				saveStatus="error"
				saveMessage="2 records failed to save"
			/>,
		);
		expect(screen.getByText("2 records failed to save")).toBeInTheDocument();
	});
});
