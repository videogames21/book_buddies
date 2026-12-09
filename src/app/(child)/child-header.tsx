import Image from "next/image";
import { AppHeader } from "@/app/_components/app-header";
import { BackLink } from "@/app/_components/back-link";
import { buttonClass } from "@/app/_components/buttons";
import { SignOutButton } from "@/app/sign-in/sign-out-button";
import { avatarSrc, type AvatarKey } from "@/server/accounts-family/avatars";
import styles from "./child-header.module.css";

/**
 * The child shell's header bar (§8.2.12). A page renders it after its own session check,
 * so the layout never reads the session (§8.1). `child` is the nickname and avatar the
 * page already read (§8.2.11); the home leaves it out, because its own heading shows them.
 * `signOut` is for the child home only. `back` is the page's back link, drawn in a row of
 * its own under the bar, in line with the app name, so it is in the same place on every
 * child page whatever the width of the page's content.
 */
export function ChildHeader({
  child,
  signOut = false,
  back,
}: {
  child?: { nickname: string; avatar: AvatarKey };
  signOut?: boolean;
  back?: { href: string; page: string };
}) {
  return (
    <>
      <AppHeader
        identity={
          child && (
            <span className={styles.identity} translate="no">
              <Image
                className={styles.avatar}
                src={avatarSrc(child.avatar)}
                alt=""
                width={40}
                height={40}
              />
              {child.nickname}
            </span>
          )
        }
        signOut={
          signOut && (
            <SignOutButton
              audience="child"
              buttonClassName={buttonClass("secondary")}
            />
          )
        }
      />
      {back && (
        <div className={styles.back}>
          <BackLink href={back.href} page={back.page} />
        </div>
      )}
    </>
  );
}
