import Link from "next/link";
import { CHILD_SIGN_IN_PATH } from "@/app/(child)/child/paths";
import {
  GROWN_UP_SIGN_IN_PATH,
  GROWN_UP_SIGN_UP_PATH,
  type Side,
} from "./side";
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
 * The Grown-up side's first toggle (§8.2.12). Until `OI-95` is answered it shows on the
 * Grown-up side only, so the Kid side has no link to any parent page (§8.1, Child
 * sign-in).
 */
export function WhoToggle() {
  return (
    <Toggle
      label="Who is signing in"
      className={styles.who}
      options={[
        { href: CHILD_SIGN_IN_PATH, text: "I'm a kid", current: false },
        { href: GROWN_UP_SIGN_IN_PATH, text: "Grown-up", current: true },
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
          href: GROWN_UP_SIGN_IN_PATH,
          text: "Sign in",
          current: side === "sign-in",
        },
        {
          href: GROWN_UP_SIGN_UP_PATH,
          text: "Create account",
          current: side === "sign-up",
        },
      ]}
    />
  );
}
