import type { UseCaseDefinition } from "../types/useCaseRegistry";
import { FINANCIAL_SPREADING_USE_CASES } from "./financialSpreadingUseCases";
import { FORECAST_ADJUSTMENT_STUDIO_USE_CASES } from "./forecastAdjustmentStudioUseCases";
import { PIPELINE_HYGIENE_INSPECTOR_USE_CASES } from "./pipelineHygieneInspectorUseCases";
import { SUPPORT_QUEUE_LOAD_BALANCER_USE_CASES } from "./supportQueueLoadBalancerUseCases";
import { LEAD_QUALIFICATION_REVIEW_USE_CASES } from "./leadQualificationReviewUseCases";
import { CUSTOMER_ONBOARDING_TRACKER_USE_CASES } from "./customerOnboardingTrackerUseCases";
import { CUSTOMER_HEALTH_RISK_REGISTER_USE_CASES } from "./customerHealthRiskRegisterUseCases";
import { CONTRACT_RENEWAL_REVIEW_USE_CASES } from "./contractRenewalReviewUseCases";
import { SUBSCRIPTION_USAGE_VALIDATION_USE_CASES } from "./subscriptionUsageValidationUseCases";
import { DUPLICATE_RECORD_RESOLUTION_WORKBENCH_USE_CASES } from "./duplicateRecordResolutionWorkbenchUseCases";
import { BULK_RECORD_OWNERSHIP_MANAGER_USE_CASES } from "./bulkRecordOwnershipManagerUseCases";
import { SETUP_AUDIT_TRAIL_EXPLORER_USE_CASES } from "./setupAuditTrailExplorerUseCases";
import { EXECUTION_ARCHITECTURE_NAVIGATOR_USE_CASES } from "./executionArchitectureNavigatorUseCases";
import { ASYNC_APEX_COMMAND_CENTER_USE_CASES } from "./asyncApexCommandCenterUseCases";
import { EVENT_MONITORING_CONSOLE_USE_CASES } from "./eventMonitoringConsoleUseCases";

/**
 * Every use case across every app, flattened into one list for the Home
 * page to group by category/app (see `pages/Home.tsx`). Adding a future
 * app means adding its own use-case list file (mirroring
 * `financialSpreadingUseCases.ts`) and spreading it in here — Home.tsx
 * itself never changes.
 */
export const ALL_USE_CASES: UseCaseDefinition[] = [
	...FINANCIAL_SPREADING_USE_CASES,
	...FORECAST_ADJUSTMENT_STUDIO_USE_CASES,
	...PIPELINE_HYGIENE_INSPECTOR_USE_CASES,
	...SUPPORT_QUEUE_LOAD_BALANCER_USE_CASES,
	...LEAD_QUALIFICATION_REVIEW_USE_CASES,
	...CUSTOMER_ONBOARDING_TRACKER_USE_CASES,
	...CUSTOMER_HEALTH_RISK_REGISTER_USE_CASES,
	...CONTRACT_RENEWAL_REVIEW_USE_CASES,
	...SUBSCRIPTION_USAGE_VALIDATION_USE_CASES,
	...DUPLICATE_RECORD_RESOLUTION_WORKBENCH_USE_CASES,
	...BULK_RECORD_OWNERSHIP_MANAGER_USE_CASES,
	...SETUP_AUDIT_TRAIL_EXPLORER_USE_CASES,
	...EXECUTION_ARCHITECTURE_NAVIGATOR_USE_CASES,
	...ASYNC_APEX_COMMAND_CENTER_USE_CASES,
	...EVENT_MONITORING_CONSOLE_USE_CASES,
];
