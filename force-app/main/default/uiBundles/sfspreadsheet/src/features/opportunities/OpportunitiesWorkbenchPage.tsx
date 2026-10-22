import { useMemo } from "react";
import { SpreadsheetWorkbench } from "../SpreadsheetWorkbench";
import { getRecordRepository } from "../../data/repositories/createRepository";

export default function OpportunitiesWorkbenchPage() {
	const repository = useMemo(() => getRecordRepository(), []);
	return <SpreadsheetWorkbench objectApiName="Opportunity" repository={repository} />;
}
