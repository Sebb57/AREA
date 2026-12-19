import { useState } from "react";
import { Navigate, useLocation } from "react-router";
import Button from "../../components/Button";
import { authClient } from "../../lib/auth-client";

type ConfirmationNavigationState = {
  source?: "signin" | "signup";
  email?: string;
};

export default function MailConfirmation() {
  const location = useLocation();
  const state = location.state as ConfirmationNavigationState | null;
  const email = state?.email ?? "";
  const [isSending, setIsSending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { data: session, isPending } = authClient.useSession();

  if (isPending) {
    return <div>Loading...</div>;
  }

  if (session) {
    return <Navigate to="/dashboard" replace />;
  }

  const resendConfirmation = async () => {
    if (!email) return;

    setError(null);
    setMessage(null);

    await authClient.sendVerificationEmail(
      {
        email,
        callbackURL: `${window.location.origin}/signin`,
      },
      {
        onRequest: () => setIsSending(true),
        onSuccess: () => setMessage("A new confirmation email has been sent."),
        onError: (ctx) =>
          setError(
            ctx.error.message || "Unable to resend the confirmation email.",
          ),
        onResponse: () => setIsSending(false),
      },
    );
  };

  if (state?.source !== "signin" && state?.source !== "signup") {
    return <Navigate to="/signin" replace />;
  }

  return (
    <section className="auth__notice">
      <h1 className="auth__title">Check your inbox</h1>
      {email && <p>A confirmation email has been sent to {email}.</p>}
      {state.source === "signin" && (
        <p>A confirmation email has been sent. Check your inbox.</p>
      )}
      {message && <p role="status">{message}</p>}
      {error && (
        <p className="auth__error" role="alert">
          {error}
        </p>
      )}
      {email && (
        <Button type="button" onClick={resendConfirmation} disabled={isSending}>
          {isSending ? "Sending..." : "Send again"}
        </Button>
      )}
    </section>
  );
}
