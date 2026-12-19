import { Link } from "react-router";
import GoogleButton from "./components/GoogleButton";
import SignInForm from "./components/SignInForm";

export default function SignInPage() {
  return (
    <>
      <SignInForm />
      <p className="auth__divider">or</p>
      <GoogleButton label="Sign in with Google" />
      <p className="auth__footer">
        New here? <Link to="/signup">Create an account</Link>
      </p>
    </>
  );
}
