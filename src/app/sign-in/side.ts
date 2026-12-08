// The sides of the shared sign-in page and their URLs (§8.2.12). Fixed strings, never
// built from a request field. Not `server-only`: the toggles and forms link with them.

export type Side = "child" | "sign-in" | "sign-up";

// The Kid side's URL is CHILD_SIGN_IN_PATH, with the child area's other paths.
export const GROWN_UP_SIGN_IN_PATH = "/sign-in?as=parent";
export const GROWN_UP_SIGN_UP_PATH = "/sign-in?as=parent&mode=sign-up";

const first = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

/**
 * `as` decides first: `as=child` is the Kid side and ignores `mode`, so the Kid side never
 * shows Create account. `mode=sign-up` applies only with `as=parent` or no `as`. Anything
 * else opens on Grown-up sign-in.
 */
export function sideOf(
  params: Record<string, string | string[] | undefined>,
): Side {
  const as = first(params.as);
  if (as === "child") return "child";
  if (as !== undefined && as !== "parent") return "sign-in";
  return first(params.mode) === "sign-up" ? "sign-up" : "sign-in";
}
