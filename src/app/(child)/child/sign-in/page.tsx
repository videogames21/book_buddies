import { redirect } from "next/navigation";
import { CHILD_SIGN_IN_PATH } from "../paths";

// A child signs in on the Kid side of the shared sign-in page now (§8.1, §8.2.12).
export default function ChildSignInPage() {
  redirect(CHILD_SIGN_IN_PATH);
}
