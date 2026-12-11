import { Link } from "react-router";
import GoogleButton from "./components/GoogleButton";
import SignInForm from "./components/SignInForm";

export default function SignInPage() {
  return (
    <>
      <SignInForm />
      <GoogleButton label="Sign in with Google" />
      <p>
        New here? <Link to="/signup">Create an account</Link>
      </p>
    </>
  );
}
