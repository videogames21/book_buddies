import { AppHeader } from "@/app/_components/app-header";
import { buttonClass } from "@/app/_components/buttons";
import { signOutAdmin } from "@/app/sign-in/actions";
import { SignOutButton } from "@/app/sign-in/sign-out-button";

/**
 * The header bar of every admin page (§8.2.12): the app name, and Sign out on the right.
 * It only displays; each page still checks the admin itself (§8.1). Review of #218.
 */
export function AdminHeader() {
  return (
    <AppHeader
      signOut={
        <SignOutButton
          audience="admin"
          signOut={signOutAdmin}
          buttonClassName={buttonClass("secondary")}
        />
      }
    />
  );
}
