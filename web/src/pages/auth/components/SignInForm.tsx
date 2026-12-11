import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import Button from "../../../components/Button";
import { authClient } from "../../../lib/auth-client";
import FormField from "./FormField";

export default function SignInForm() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    await authClient.signIn.username(
      { username, password },
      {
        onRequest: () => setIsLoading(true),
        onSuccess: () => navigate("/dashboard"),
        onError: (ctx) => {
          setIsLoading(false);
          setError(ctx.error.message || "Invalid username or password.");
        },
      },
    );
  };

  return (
    <form className="auth__form" onSubmit={handleSubmit}>
      <h1 className="auth__title">Sign in</h1>

      {error && (
        <p className="auth__error" role="alert">
          {error}
        </p>
      )}

      <FormField
        label="Username"
        name="username"
        type="text"
        value={username}
        onChange={(e) => setUsername(e.target.value)}
        autoComplete="username"
        required
      />

      <FormField
        label="Password"
        name="password"
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        autoComplete="current-password"
        required
      />

      <Button type="submit" disabled={isLoading}>
        {isLoading ? "Signing in..." : "Sign in"}
      </Button>
    </form>
  );
}
