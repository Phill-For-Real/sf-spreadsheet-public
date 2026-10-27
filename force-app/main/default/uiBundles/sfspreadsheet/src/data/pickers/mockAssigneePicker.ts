import { CASE_ASSIGNEES } from "../../mocks/mockCaseData";
import type { AssigneeOption } from "./assigneePicker";

/** Mock-mode counterpart to assigneePicker.ts, searching the fixed mock assignee list instead of issuing a GraphQL request. */
export function searchMockAssignees(term: string): AssigneeOption[] {
	const needle = term.trim().toLowerCase();
	if (needle === "") return [];
	return CASE_ASSIGNEES.filter((a) => a.name.toLowerCase().includes(needle));
}

/** Mock-mode counterpart to listQueues. */
export function listMockQueues(): AssigneeOption[] {
	return CASE_ASSIGNEES.filter((a) => a.isQueue);
}
