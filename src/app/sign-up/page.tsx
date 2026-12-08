import { redirect } from "next/navigation";
import { GROWN_UP_SIGN_UP_PATH } from "@/app/sign-in/side";

// Create account is the Grown-up side of the shared sign-in page now (§8.2.12).
export default function SignUpPage() {
  redirect(GROWN_UP_SIGN_UP_PATH);
}
