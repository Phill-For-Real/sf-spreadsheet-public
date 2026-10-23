import type { RouteObject } from 'react-router';
import AppLayout from './appLayout';
import Home from './pages/Home';
import NotFound from './pages/NotFound';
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
        path: "financial-spreading",
        element: <FinancialSpreadListPage />,
        handle: { showInNavigation: true, label: "Financial Spreading" }
      },
      {
        path: "financial-spreading/:spreadId",
        element: <FinancialStatementWorkbench />,
      },
      {
        path: '*',
        element: <NotFound />
      }
    ]
  }
];
