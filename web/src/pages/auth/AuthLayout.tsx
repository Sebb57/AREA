import { Navigate, Outlet } from "react-router";
import { authClient } from "../../lib/auth-client";

export default function AuthLayout() {
  const { data: session, isPending } = authClient.useSession();

  if (isPending) {
    return <div>Loading...</div>;
  }

  if (session) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <main>
      <Outlet />
    </main>
  );
}
