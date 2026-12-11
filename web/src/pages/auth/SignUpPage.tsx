import { Link } from "react-router";
import GoogleButton from "./components/GoogleButton";
import SignUpForm from "./components/SignUpForm";

export default function SignUpPage() {
  return (
    <>
      <SignUpForm />
      <GoogleButton label="Sign up with Google" />
      <p>
        Already have an account? <Link to="/signin">Sign in</Link>
      </p>
    </>
  );
}
