import { createAuthClient } from "better-auth/react";
import { usernameClient } from "better-auth/client/plugins";

const apiUrl = import.meta.env.VITE_API_URL;
if (!apiUrl) {
  throw new Error("Set VITE_API_URL in web/.env (see web/.env.example)");
}

export const authClient = createAuthClient({
  baseURL: apiUrl,
  plugins: [usernameClient()],
});
