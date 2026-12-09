import { redirect } from "next/navigation";
import { PARENT_SIGN_UP_PATH } from "@/app/sign-in/side";

// Create account is the Parent side of the shared sign-in page now (§8.2.12).
export default function SignUpPage() {
  redirect(PARENT_SIGN_UP_PATH);
}
