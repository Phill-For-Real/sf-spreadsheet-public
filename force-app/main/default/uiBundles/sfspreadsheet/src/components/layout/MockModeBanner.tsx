import { FlaskConical } from "lucide-react";

/**
 * Required visible indicator whenever mock mode is active (see
 * data/repositories/createRepository.ts for the gating logic that keeps
 * this off in production builds). Deliberately loud — amber, icon, fixed
 * position — so it's never mistaken for a connection to a real org.
 */
export function MockModeBanner() {
	return (
		<div
			className="flex items-center justify-center gap-2 bg-amber-100 px-3 py-1 text-xs font-medium text-amber-900"
			role="status"
		>
			<FlaskConical className="size-3.5" />
			Mock mode active — data is local and not connected to Salesforce
		</div>
	);
}
