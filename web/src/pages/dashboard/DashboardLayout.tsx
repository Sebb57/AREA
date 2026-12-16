import { Navigate, Outlet } from "react-router";
import ThemeToggle from "../../components/ThemeToggle";
import TopBar from "../../components/TopBar";
import { authClient } from "../../lib/auth-client";
import ProfileMenu from "../../components/ProfileMenu";
import "./DashboardLayout.css";

export default function DashboardLayout() {
  const { data: session, isPending } = authClient.useSession();

  if (isPending) {
    return <div>Loading...</div>;
  }

  if (!session) {
    return <Navigate to="/signin" replace />;
  }

  return (
    <>
      <TopBar>
        <ThemeToggle />
        <ProfileMenu />
      </TopBar>
      <main className="dashboard">
        <Outlet />
      </main>
    </>
  );
}
