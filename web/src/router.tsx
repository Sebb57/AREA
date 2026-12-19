import { createBrowserRouter, Navigate, redirect } from "react-router";
import AuthLayout from "./pages/auth/AuthLayout";
import SignInPage from "./pages/auth/SignInPage";
import SignUpPage from "./pages/auth/SignUpPage";
import DashboardLayout from "./pages/dashboard/DashboardLayout";
import DashboardPage from "./pages/dashboard/DashboardPage";
import MailConfirmation from "./pages/auth/MailConfirmation";
import WorkflowLayout from "./pages/workflow/WorkflowLayout";
import { WorkflowPage } from "./pages/workflow/WorkflowPage";

export const router = createBrowserRouter([
  {
    path: "/",
    loader: ({ request }) =>
      redirect(`/dashboard${new URL(request.url).search}`),
  },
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
    element: <WorkflowLayout />,
    children: [
      { path: "/workflow/new", element: <WorkflowPage /> },
      { path: "/workflow/:id", element: <WorkflowPage /> },
    ],
  },

  { path: "*", element: <Navigate to="/" replace /> },
]);
