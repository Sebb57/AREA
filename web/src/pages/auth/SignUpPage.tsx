import { Link } from "react-router";
import GoogleButton from "./components/GoogleButton";
import SignUpForm from "./components/SignUpForm";

export default function SignUpPage() {
  return (
    <>
      <SignUpForm />
      <p className="auth__divider">or</p>
      <GoogleButton label="Sign up with Google" />
      <p className="auth__footer">
        Already have an account? <Link to="/signin">Sign in</Link>
      </p>
    </>
  );
}
