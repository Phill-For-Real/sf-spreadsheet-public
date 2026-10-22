import { Download, Eye, EyeOff, RefreshCw, Redo2, Undo2, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import {
	DropdownMenu,
	DropdownMenuCheckboxItem,
	DropdownMenuContent,
	DropdownMenuTrigger,
} from "../ui/dropdown-menu";
import type { FieldMetadata } from "../../types/record";

export interface SpreadsheetToolbarProps {
	fieldMetadata: FieldMetadata[];
	visibleFields: Set<string>;
	onToggleFieldVisibility: (fieldApiName: string) => void;
	searchTerm: string;
	onSearchTermChange: (term: string) => void;
	recordCount: number;
	modifiedRecordCount: number;
	errorCount: number;
	canUndo: boolean;
	canRedo: boolean;
	onUndo: () => void;
	onRedo: () => void;
	onDiscard: () => void;
	onRefresh: () => void;
	onExportCsv: () => void;
	isRefreshing: boolean;
}

/**
 * Secondary toolbar beneath the top navigation: search/filter entry point,
 * column visibility, live counts (records/modified/errors), and the
 * actions that operate on the current draft (undo/redo/save/discard) or
 * the loaded dataset (refresh, export). Kept separate from the top nav so
 * object-switching (Opportunities/Accounts) stays in the nav bar while this
 * bar's content is specific to whichever object is active.
 */
export function SpreadsheetToolbar({
	fieldMetadata,
	visibleFields,
	onToggleFieldVisibility,
	searchTerm,
	onSearchTermChange,
	recordCount,
	modifiedRecordCount,
	errorCount,
	canUndo,
	canRedo,
	onUndo,
	onRedo,
	onDiscard,
	onRefresh,
	onExportCsv,
	isRefreshing,
}: SpreadsheetToolbarProps) {
	const [columnMenuOpen, setColumnMenuOpen] = useState(false);

	return (
		<div className="flex flex-wrap items-center gap-2 border-b border-gray-200 bg-white px-3 py-2">
			<Input
				value={searchTerm}
				onChange={(e) => onSearchTermChange(e.target.value)}
				placeholder="Filter loaded records…"
				aria-label="Filter loaded records"
				className="h-8 w-56"
			/>

			<DropdownMenu open={columnMenuOpen} onOpenChange={setColumnMenuOpen}>
				<DropdownMenuTrigger asChild>
					<Button variant="outline" size="sm" className="h-8">
						{visibleFields.size === fieldMetadata.length ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
						Columns
					</Button>
				</DropdownMenuTrigger>
				<DropdownMenuContent align="start" className="w-56">
					{fieldMetadata.map((field) => (
						<DropdownMenuCheckboxItem
							key={field.fieldApiName}
							checked={visibleFields.has(field.fieldApiName)}
							onCheckedChange={() => onToggleFieldVisibility(field.fieldApiName)}
							onSelect={(e) => e.preventDefault()}
						>
							{field.label}
						</DropdownMenuCheckboxItem>
					))}
				</DropdownMenuContent>
			</DropdownMenu>

			<div className="h-6 w-px bg-gray-200" aria-hidden="true" />

			<Button variant="ghost" size="sm" className="h-8" onClick={onUndo} disabled={!canUndo} aria-label="Undo">
				<Undo2 className="size-4" />
			</Button>
			<Button variant="ghost" size="sm" className="h-8" onClick={onRedo} disabled={!canRedo} aria-label="Redo">
				<Redo2 className="size-4" />
			</Button>

			<div className="h-6 w-px bg-gray-200" aria-hidden="true" />

			<span className="text-xs text-gray-600">{recordCount.toLocaleString()} records</span>
			<span
				className={`text-xs ${modifiedRecordCount > 0 ? "font-medium text-amber-700" : "text-gray-400"}`}
				aria-label={`${modifiedRecordCount} unsaved changes`}
			>
				{modifiedRecordCount} unsaved
			</span>
			<span
				className={`text-xs ${errorCount > 0 ? "font-medium text-red-700" : "text-gray-400"}`}
				aria-label={`${errorCount} validation errors`}
			>
				{errorCount} errors
			</span>

			<div className="ml-auto flex items-center gap-2">
				<Button variant="outline" size="sm" className="h-8" onClick={onExportCsv}>
					<Download className="size-4" />
					Export CSV
				</Button>
				<Button variant="outline" size="sm" className="h-8" onClick={onRefresh} disabled={isRefreshing}>
					<RefreshCw className={`size-4 ${isRefreshing ? "animate-spin" : ""}`} />
					Refresh
				</Button>
				<Button
					variant="outline"
					size="sm"
					className="h-8"
					onClick={onDiscard}
					disabled={modifiedRecordCount === 0}
				>
					<Trash2 className="size-4" />
					Discard
				</Button>
			</div>
		</div>
	);
}
