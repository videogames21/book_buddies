import Link from "next/link";
import { CHILD_SIGN_IN_PATH } from "@/app/(child)/child/paths";
import { PARENT_SIGN_IN_PATH, PARENT_SIGN_UP_PATH, type Side } from "./side";
import styles from "./sign-in.module.css";

function Toggle({
  label,
  className,
  options,
}: {
  label: string;
  className: string | undefined;
  options: { href: string; text: string; current: boolean }[];
}) {
  return (
    <nav aria-label={label}>
      <ul className={`${styles.toggle} ${className ?? ""}`}>
        {options.map(({ href, text, current }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={current ? "true" : undefined}
              prefetch={false}
            >
              {text}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/**
 * The first toggle, on every side (§8.2.12). From the Kid side, Parent opens Parent sign-in,
 * never Create account (§8.1, Child sign-in; team decision 2026-12-08, client to confirm,
 * `OI-95`).
 */
export function WhoToggle({ side }: { side: Side }) {
  return (
    <Toggle
      label="Who is signing in"
      className={styles.who}
      options={[
        {
          href: CHILD_SIGN_IN_PATH,
          text: "I'm a kid",
          current: side === "child",
        },
        {
          href: PARENT_SIGN_IN_PATH,
          text: "Parent",
          current: side !== "child",
        },
      ]}
    />
  );
}

export function ModeToggle({ side }: { side: Exclude<Side, "child"> }) {
  return (
    <Toggle
      label="Sign in or create an account"
      className={styles.mode}
      options={[
        {
          href: PARENT_SIGN_IN_PATH,
          text: "Sign in",
          current: side === "sign-in",
        },
        {
          href: PARENT_SIGN_UP_PATH,
          text: "Create account",
          current: side === "sign-up",
        },
      ]}
    />
  );
}
