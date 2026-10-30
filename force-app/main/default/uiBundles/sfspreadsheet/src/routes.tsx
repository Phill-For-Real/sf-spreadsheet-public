import type { RouteObject } from 'react-router';
import AppLayout from './appLayout';
import Home from './pages/Home';
import NotFound from './pages/NotFound';
import FinancialSpreadListPage from "./features/financialSpreads/FinancialSpreadListPage";
import FinancialStatementWorkbench from "./features/financialSpreads/FinancialStatementWorkbench";
import { ForecastAdjustmentStudioPage } from "./features/forecastAdjustmentStudio/ForecastAdjustmentStudioPage";
import PipelineHygieneInspectorPage from "./features/pipelineHygieneInspector/PipelineHygieneInspectorPage";
import { SupportQueueLoadBalancerPage } from "./features/supportQueueLoadBalancer/SupportQueueLoadBalancerPage";
import LeadQualificationReviewPage from "./features/leadQualificationReview/LeadQualificationReviewPage";
import { CustomerOnboardingTrackerPage } from "./features/customerOnboardingTracker/CustomerOnboardingTrackerPage";
import CustomerHealthRiskRegisterPage from "./features/customerHealthRiskRegister/CustomerHealthRiskRegisterPage";
import ContractRenewalReviewPage from "./features/contractRenewalReview/ContractRenewalReviewPage";
import SubscriptionUsageValidationPage from "./features/subscriptionUsageValidation/SubscriptionUsageValidationPage";
import DuplicateRecordResolutionWorkbenchPage from "./features/duplicateRecordResolutionWorkbench/DuplicateRecordResolutionWorkbenchPage";
import { BulkRecordOwnershipManagerPage } from "./features/bulkRecordOwnershipManager/BulkRecordOwnershipManagerPage";
import SetupAuditTrailExplorerPage from "./features/setupAuditTrailExplorer/SetupAuditTrailExplorerPage";
import ExecutionArchitectureNavigatorPage from "./features/executionArchitectureNavigator/ExecutionArchitectureNavigatorPage";
import AsyncApexCommandCenterPage from "./features/asyncApexCommandCenter/AsyncApexCommandCenterPage";
import EventMonitoringConsolePage from "./features/eventMonitoringConsole/EventMonitoringConsolePage";

export const routes: RouteObject[] = [
  {
    path: "/",
    element: <AppLayout />,
    children: [
      {
        index: true,
        element: <Home />,
        handle: { showInNavigation: true, label: "Home" }
      },
      {
        path: "financial-spreading",
        element: <FinancialSpreadListPage />,
        handle: { showInNavigation: true, label: "Financial Spreading" }
      },
      {
        path: "financial-spreading/:spreadId",
        element: <FinancialStatementWorkbench />,
      },
      {
        path: "forecast-adjustment-studio",
        element: <ForecastAdjustmentStudioPage />,
      },
      {
        path: "pipeline-hygiene-inspector",
        element: <PipelineHygieneInspectorPage />,
      },
      {
        path: "support-queue-load-balancer",
        element: <SupportQueueLoadBalancerPage />,
      },
      {
        path: "lead-qualification-review",
        element: <LeadQualificationReviewPage />,
      },
      {
        path: "customer-onboarding-tracker",
        element: <CustomerOnboardingTrackerPage />,
      },
      {
        path: "customer-health-risk-register",
        element: <CustomerHealthRiskRegisterPage />,
      },
      {
        path: "contract-renewal-review",
        element: <ContractRenewalReviewPage />,
      },
      {
        path: "subscription-usage-validation",
        element: <SubscriptionUsageValidationPage />,
      },
      {
        path: "duplicate-record-resolution-workbench",
        element: <DuplicateRecordResolutionWorkbenchPage />,
      },
      {
        path: "bulk-record-ownership-manager",
        element: <BulkRecordOwnershipManagerPage />,
      },
      {
        path: "setup-audit-trail-explorer",
        element: <SetupAuditTrailExplorerPage />,
      },
      {
        path: "execution-architecture-navigator",
        element: <ExecutionArchitectureNavigatorPage />,
      },
      {
        path: "async-apex-command-center",
        element: <AsyncApexCommandCenterPage />,
      },
      {
        path: "event-monitoring-console",
        element: <EventMonitoringConsolePage />,
      },
      {
        path: '*',
        element: <NotFound />
      }
    ]
  }
];
