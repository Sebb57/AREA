import { Navigate, Outlet } from "react-router";
import ThemeToggle from "../../components/ThemeToggle";
import TopBar from "../../components/TopBar";
import { authClient } from "../../lib/auth-client";
import "./AuthLayout.css";

export default function AuthLayout() {
  const { data: session, isPending } = authClient.useSession();

  if (isPending) {
    return <div>Loading...</div>;
  }

  if (session) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <>
      <TopBar>
        <ThemeToggle />
      </TopBar>
      <main className="auth">
        <div className="auth__card">
          <Outlet />
        </div>
      </main>
    </>
  );
}
