import { useMemo } from "react";
import { SpreadsheetWorkbench } from "../SpreadsheetWorkbench";
import { getRecordRepository } from "../../data/repositories/createRepository";

export default function AccountsWorkbenchPage() {
	const repository = useMemo(() => getRecordRepository(), []);
	return <SpreadsheetWorkbench objectApiName="Account" repository={repository} />;
}
