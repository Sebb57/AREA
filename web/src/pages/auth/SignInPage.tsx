import { Link } from "react-router";
import SignInForm from "./components/SignInForm";

export default function SignInPage() {
  return (
    <>
      <SignInForm />
      <p>
        New here? <Link to="/signup">Create an account</Link>
      </p>
    </>
  );
}
