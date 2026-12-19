import { Outlet } from "react-router";
import AppHeader from "../../components/AppHeader";
import RequireAuth from "../../components/RequireAuth";
import "./WorkflowLayout.css";

export default function WorkflowLayout() {
  return (
    <RequireAuth>
      <AppHeader />
      <main className="workflow-layout">
        <Outlet />
      </main>
    </RequireAuth>
  );
}
