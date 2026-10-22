import type { RouteObject } from 'react-router';
import AppLayout from './appLayout';
import Home from './pages/Home';
import NotFound from './pages/NotFound';
import AccountSearch from "./pages/AccountSearch";
import AccountObjectDetail from "./pages/AccountObjectDetailPage";
import WorkbenchLayout from "./features/WorkbenchLayout";
import OpportunitiesWorkbenchPage from "./features/opportunities/OpportunitiesWorkbenchPage";
import AccountsWorkbenchPage from "./features/accounts/AccountsWorkbenchPage";
import FinancialSpreadListPage from "./features/financialSpreads/FinancialSpreadListPage";
import FinancialStatementWorkbench from "./features/financialSpreads/FinancialStatementWorkbench";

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
        path: "workbench",
        element: <WorkbenchLayout />,
        handle: { showInNavigation: false },
        children: [
          {
            index: true,
            element: <OpportunitiesWorkbenchPage />,
          },
          {
            path: "opportunities",
            element: <OpportunitiesWorkbenchPage />,
            handle: { showInNavigation: true, label: "Spreadsheet Workbench" }
          },
          {
            path: "accounts",
            element: <AccountsWorkbenchPage />,
          },
          {
            path: "financial-spreads",
            element: <FinancialSpreadListPage />,
            handle: { showInNavigation: true, label: "Financial Spreads" }
          },
          {
            path: "financial-spreads/:spreadId",
            element: <FinancialStatementWorkbench />,
          },
        ]
      },
      {
        path: '*',
        element: <NotFound />
      },
      {
        path: "accounts/:recordId",
        element: <AccountObjectDetail />
      },
      {
        path: "accounts",
        element: <AccountSearch />
      }
    ]
  }
];
