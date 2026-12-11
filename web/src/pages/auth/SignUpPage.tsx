import { Link } from "react-router";

export default function SignUpPage() {
  return (
    <>
      <h1>Sign up</h1>
      {/* TODO: <SignUpForm /> */}
      <p>
        Already have an account? <Link to="/signin">Sign in</Link>
      </p>
    </>
  );
}
