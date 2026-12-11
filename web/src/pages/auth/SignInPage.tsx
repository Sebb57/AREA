import { Link } from "react-router";

export default function SignInPage() {
  return (
    <>
      <h1>Sign in</h1>
      {/* TODO: <SignInForm /> */}
      <p>
        No account? <Link to="/signup">Sign up</Link>
      </p>
    </>
  );
}
