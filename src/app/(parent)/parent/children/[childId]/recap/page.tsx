import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { BackLink } from "@/app/_components/back-link";
import { buttonClass } from "@/app/_components/buttons";
import { interestName, RadarChart } from "@/app/_components/radar-chart";
import { Shell } from "@/app/_components/shell";
import { avatarSrc } from "@/server/accounts-family/avatars";
import {
  RECAP_PERIODS,
  getRecapForParent,
  type Recap,
  type RecapPeriod,
} from "@/server/accounts-family/recap";
import { requireParent } from "@/server/identity-access/sessions";
import { LocalTime } from "../../../local-time";
import { SIGN_IN_PATH } from "../../../onboarding/paths";
import { emptyMessage, lineWording, summarySentence } from "./recap-wording";
import styles from "./recap.module.css";
import { recapParamsSchema } from "./schema";

// UC-PAR-view-growth-report steps 3-4, 2b and 3a (design/par.md, Parent Dashboard
// components and screens). Read on every load. The layout's parent bar is the header bar
// with Sign out, so the shell gets no second header.
export const dynamic = "force-dynamic";
export const metadata = { title: "Recap · BookBuddies" };

const HOME_PATH = "/parent";
const CHART_MINIMUM = 3;
const PERIOD_LABELS: Record<RecapPeriod, string> = {
  week: "Past week",
  month: "Past month",
};

export default async function RecapPage({
  params,
  searchParams,
}: {
  params: Promise<{ childId: string }>;
  searchParams?: Promise<{ period?: string | string[] }>;
}) {
  const session = await requireParent();
  if (!session.ok) {
    // Sign-in does not take `next` yet; UC-PAR-revoke-consent (#65) adds it.
    if (session.error.code === "NOT_SIGNED_IN") redirect(SIGN_IN_PATH);
    notFound();
  }
  const input = recapParamsSchema.safeParse({
    childId: (await params).childId,
    period: (await searchParams)?.period,
  });
  if (!input.success) notFound();
  const { childId, period } = input.data;

  const result = await getRecapForParent(
    session.data.familyId,
    childId,
    period,
  );
  if (!result.ok) {
    if (result.error.code === "CHILD_NOT_FOUND") notFound();
    // 3b: the route's error page offers Try again; nothing partial is shown.
    if (result.error.code === "LOAD_FAILED") {
      throw new Error("The recap could not be loaded.");
    }
  }

  return (
    <Shell audience="parent">
      <main className={styles.page}>
        <BackLink href={HOME_PATH} page="home" />
        {result.ok ? (
          <RecapView recap={result.data} childId={childId} />
        ) : (
          <ConsentWithdrawn />
        )}
      </main>
    </Shell>
  );
}

function Heading({ child }: { child: Recap["child"] }) {
  return (
    <h1 className={styles.heading}>
      <Image src={avatarSrc(child.avatar)} alt="" width={48} height={48} />
      {child.nickname}&rsquo;s recap
    </h1>
  );
}

/**
 * 2b: under the back link, only the message and the way to the family's data rights.
 * The refusal carries no child data, so the heading names no child.
 */
function ConsentWithdrawn() {
  return (
    <>
      <h1>Recap</h1>
      <p>
        Consent for your family was withdrawn, so this recap is no longer shown.
      </p>
      <Link
        className={buttonClass("secondary")}
        href="/parent/settings/child-data"
        prefetch={false}
      >
        Review or download child data
      </Link>
    </>
  );
}

function RecapView({ recap, childId }: { recap: Recap; childId: string }) {
  const { child, period, counts, interests, batches, lines } = recap;
  // 3a: one message in place of the summary and the two dated sections; the
  // interests are today's, so they still show.
  const empty = lines.length === 0 && batches.length === 0;
  return (
    <>
      <Heading child={child} />
      <nav aria-label="Recap period" className={styles.periods}>
        {RECAP_PERIODS.map((option) => (
          <Link
            key={option}
            href={`/parent/children/${childId}/recap?period=${option}`}
            aria-current={option === period ? "page" : undefined}
            prefetch={false}
          >
            {PERIOD_LABELS[option]}
          </Link>
        ))}
      </nav>

      {empty ? (
        <p>{emptyMessage(child.nickname, period)}</p>
      ) : (
        <section aria-labelledby="summary">
          <h2 id="summary">Summary</h2>
          <p>{summarySentence(child.nickname, period, counts)}</p>
        </section>
      )}

      <section aria-labelledby="interests">
        <h2 id="interests">Reading interests</h2>
        {interests.length >= CHART_MINIMUM ? (
          <RadarChart interests={interests} />
        ) : interests.length > 0 ? (
          <ul>
            {interests.map(({ key, label }) => (
              <li key={key}>{interestName(label)}</li>
            ))}
          </ul>
        ) : null}
        <p>
          {interests.length > 0
            ? `These are ${child.nickname}’s interests today.`
            : `${child.nickname} has no reading interests yet.`}
        </p>
      </section>

      {empty ? null : (
        <>
          <section aria-labelledby="batches">
            <h2 id="batches">Recommendations you confirmed</h2>
            <ul className={styles.dated}>
              {batches.map(({ batchId, confirmedAt, books }) => (
                <li key={batchId}>
                  <LocalTime iso={confirmedAt.toISOString()} />
                  <ul>
                    {books.map(({ bookId, title, author }) => (
                      <li key={bookId}>
                        {title}, {author}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="activity">
            <h2 id="activity">Bookshelf activity</h2>
            <ul className={styles.dated}>
              {lines.map(({ at, line }) => (
                <li key={`${line.kind}:${line.bookId}`}>
                  <LocalTime iso={at.toISOString()} />
                  <span>{lineWording(line, child.nickname)}</span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </>
  );
}
