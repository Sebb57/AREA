import { Link } from "react-router";
import SignUpForm from "./components/SignUpForm";

export default function SignUpPage() {
  return (
    <>
      <SignUpForm />
      <p>
        Already have an account? <Link to="/signin">Sign in</Link>
      </p>
    </>
  );
}
