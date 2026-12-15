import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import Button from "../../../components/Button";
import { authClient } from "../../../lib/auth-client";
import FormField from "./FormField";

export default function SignUpForm() {
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    await authClient.signUp.email(
      {
        username,
        email,
        password,
        name: username,
        callbackURL: `${window.location.origin}/signin`,
      },
      {
        onRequest: () => setIsLoading(true),
        onSuccess: () => {
          setIsLoading(false);
          navigate("/mail-confirmation", {
            state: { source: "signup", email },
          });
        },
        onError: (ctx) => {
          setIsLoading(false);
          setError(ctx.error.message || "Failed to create account.");
        },
      },
    );
  };

  return (
    <form className="auth__form" onSubmit={handleSubmit}>
      <h1 className="auth__title">Create account</h1>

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
        label="Email"
        name="email"
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        autoComplete="email"
        required
      />

      <FormField
        label="Password"
        name="password"
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        autoComplete="new-password"
        required
      />

      <Button type="submit" disabled={isLoading}>
        {isLoading ? "Creating account..." : "Sign up"}
      </Button>
    </form>
  );
}
