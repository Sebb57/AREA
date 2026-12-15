import { createBrowserRouter, Navigate } from "react-router";
import AuthLayout from "./pages/auth/AuthLayout";
import SignInPage from "./pages/auth/SignInPage";
import SignUpPage from "./pages/auth/SignUpPage";
import DashboardLayout from "./pages/dashboard/DashboardLayout";
import DashboardPage from "./pages/dashboard/DashboardPage";
import MailConfirmation from "./pages/auth/MailConfirmation";
import { WorkflowPage } from "./pages/workflow/WorkflowPage";

export const router = createBrowserRouter([
  { path: "/", element: <Navigate to="/dashboard" replace /> },
  {
    element: <AuthLayout />,
    children: [
      { path: "/signin", element: <SignInPage /> },
      { path: "/signup", element: <SignUpPage /> },
      { path: "/mail-confirmation", element: <MailConfirmation /> },
    ],
  },
  {
    path: "/dashboard",
    element: <DashboardLayout />,
    children: [{ index: true, element: <DashboardPage /> }],
  },
  {
    path: "/workflow",
    element: <WorkflowPage />,
  },
  { path: "*", element: <Navigate to="/" replace /> },
]);
