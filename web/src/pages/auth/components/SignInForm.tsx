import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import Button from "../../../components/Button";
import { authClient } from "../../../lib/auth-client";
import FormField from "./FormField";

export default function SignInForm() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isEmailUnverified, setIsEmailUnverified] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsEmailUnverified(false);

    await authClient.signIn.username(
      { username, password },
      {
        onRequest: () => setIsLoading(true),
        onSuccess: () => navigate("/dashboard"),
        onError: (ctx) => {
          setIsLoading(false);

          setError(ctx.error.message || "Invalid username or password.");
          setIsEmailUnverified(
            ctx.error.status === 403 && ctx.error.code === "EMAIL_NOT_VERIFIED",
          );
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
      {isEmailUnverified && (
        <p>
          Your email address is not confirmed.{" "}
          <Link to="/mail-confirmation" state={{ source: "signin" }}>
            Resend the confirmation email
          </Link>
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
