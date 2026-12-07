import Image from "next/image";
import { AppHeader } from "@/app/_components/app-header";
import { avatarSrc, type AvatarKey } from "@/server/accounts-family/avatars";
import styles from "./child-header.module.css";
import { SignOutButton } from "./child/sign-out-button";

/**
 * The child shell's header bar (§8.2.12). A page renders it after its own session check,
 * so the layout never reads the session (§8.1). `child` is the nickname and avatar the
 * page already read (§8.2.11); the home leaves it out, because its own heading shows them.
 * `signOut` is for the child home only.
 */
export function ChildHeader({
  child,
  signOut = false,
}: {
  child?: { nickname: string; avatar: AvatarKey };
  signOut?: boolean;
}) {
  return (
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
      signOut={signOut && <SignOutButton />}
    />
  );
}
