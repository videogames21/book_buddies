import { BackLink } from "@/app/_components/back-link";
import { Shell } from "@/app/_components/shell";
import { SIGN_IN_PATH } from "@/app/(parent)/parent/onboarding/paths";
import { ForgotPasswordForm } from "./forgot-password-form";
import styles from "@/app/sign-in/sign-in.module.css";

export const metadata = { title: "Forgot password · BookBuddies" };

// Password reset request (OI-44), linked from sign-in and from sign-up's 4a error, in the
// public shell (§8.2.12). It always goes back to Grown-up sign-in.
export default function ForgotPasswordPage() {
  return (
    <Shell audience="public">
      <main className={styles.page}>
        <BackLink href={SIGN_IN_PATH} page="sign in" />
        <ForgotPasswordForm />
      </main>
    </Shell>
  );
}
