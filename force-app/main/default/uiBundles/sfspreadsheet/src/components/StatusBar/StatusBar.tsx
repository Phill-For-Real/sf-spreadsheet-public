import { CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import { cn } from "../../lib/utils";

export interface StatusBarProps {
	loadedCount: number;
	totalCount?: number;
	selectedCellCount: number;
	modifiedRecordCount: number;
	errorCount: number;
	lastRefreshedAt: Date | null;
	saveStatus: "idle" | "pending" | "saving" | "success" | "error";
	saveMessage?: string;
}

/**
 * Bottom status bar: a persistent, at-a-glance summary of grid state so
 * users don't have to scroll up to the toolbar counts to know whether it's
 * safe to navigate away or save.
 */
export function StatusBar({
	loadedCount,
	totalCount,
	selectedCellCount,
	modifiedRecordCount,
	errorCount,
	lastRefreshedAt,
	saveStatus,
	saveMessage,
}: StatusBarProps) {
	return (
		<div
			className="flex items-center gap-4 border-t border-gray-200 bg-gray-50 px-4 py-1.5 text-xs text-gray-600"
			role="status"
			aria-live="polite"
		>
			<span>
				{loadedCount.toLocaleString()} record{loadedCount === 1 ? "" : "s"} loaded
				{totalCount !== undefined ? ` of ${totalCount.toLocaleString()}` : ""}
			</span>
			<span aria-hidden="true">·</span>
			<span>{selectedCellCount.toLocaleString()} cell{selectedCellCount === 1 ? "" : "s"} selected</span>
			<span aria-hidden="true">·</span>
			<span className={cn(modifiedRecordCount > 0 && "font-medium text-amber-700")}>
				{modifiedRecordCount.toLocaleString()} record{modifiedRecordCount === 1 ? "" : "s"} modified
			</span>
			<span aria-hidden="true">·</span>
			<span className={cn(errorCount > 0 && "font-medium text-red-700")}>
				{errorCount.toLocaleString()} validation error{errorCount === 1 ? "" : "s"}
			</span>
			<span aria-hidden="true">·</span>
			<span>
				Last refreshed:{" "}
				{lastRefreshedAt
					? lastRefreshedAt.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" })
					: "never"}
			</span>
			<span className="ml-auto flex items-center gap-1.5">
				<SaveStatusIndicator status={saveStatus} message={saveMessage} />
			</span>
		</div>
	);
}

function SaveStatusIndicator({ status, message }: { status: StatusBarProps["saveStatus"]; message?: string }) {
	if (status === "idle") return null;
	if (status === "pending") {
		return (
			<>
				<span className="size-2 rounded-full bg-amber-500" aria-hidden="true" />
				<span className="text-amber-700">Unsaved changes — saving shortly…</span>
			</>
		);
	}
	if (status === "saving") {
		return (
			<>
				<Loader2 className="size-3.5 animate-spin text-blue-600" />
				<span className="text-blue-700">Saving…</span>
			</>
		);
	}
	if (status === "success") {
		return (
			<>
				<CheckCircle2 className="size-3.5 text-green-600" />
				<span className="text-green-700">{message ?? "Saved"}</span>
			</>
		);
	}
	return (
		<>
			<AlertCircle className="size-3.5 text-red-600" />
			<span className="text-red-700">{message ?? "Save failed"}</span>
		</>
	);
}
