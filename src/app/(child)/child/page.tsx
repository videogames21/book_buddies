import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { avatarSrc } from "@/server/accounts-family/avatars";
import { getChildDisplay } from "@/server/accounts-family/child-accounts";
import { requireChild } from "@/server/identity-access/sessions";
import { logUnexpectedError } from "@/server/lib/log";
import { getInterestProfileForChild } from "@/server/recommendation/interest-signals";
import { isRulesQuizAvailable } from "@/server/recommendation/quiz-submission";
import { listApprovedPicksForChild } from "@/server/recommendation/reactions";
import {
  listShelfHistoryForChild,
  type HistoryGroupName,
  type HistoryLine,
} from "@/server/shelf/shelf-history";
import styles from "./child.module.css";
import dashboard from "./dashboard.module.css";
import {
  CHILD_HOME_PATH,
  CHILD_RECOMMENDATIONS_PATH,
  CHILD_SHELF_PATH,
  CHILD_SIGN_IN_PATH,
} from "./paths";
import { interestName, RadarChart } from "./radar-chart";
import { StartRecommendationQuizButton } from "./recommendations/quiz/start-button";
import { SignOutButton } from "./sign-out-button";

// The child's home screen, which is the dashboard (UC-SHLF-kid-dashboard;
// design/shlf.md). Read on every load and writes nothing (POST-2). The three sections
// are all or nothing (2a): if any of their reads fails, one retry message replaces
// them, and the navigation and "Sign out" stay. Only book data, the nickname and
// avatar, and words reach the screen: no number, count, date or time (§8.2.11).
export const dynamic = "force-dynamic";

const NO_PICKS = "No picks yet. Tap Get recommendations to ask for some!";
const NO_INTERESTS = "Your chart fills in as you pick books.";
const NO_HISTORY =
  "Nothing here yet. What you do with your books shows up here.";
/** Below this many interests there is no shape to draw (5a). */
const CHART_MINIMUM = 3;
const LOAD_FAILED = "We couldn't load your books just now.";

const GROUP_LABELS: Record<HistoryGroupName, string> = {
  today: "Today",
  thisWeek: "This week",
  earlier: "Earlier",
};

const CATEGORY_LABELS = {
  readingNow: "Reading Now",
  wantToRead: "Want to Read",
  maybeLater: "Maybe Later",
  finished: "Finished",
} as const;

// Words, never a number (BR-kid-no-metrics).
const RATING_LABELS = {
  lovedIt: "Loved it",
  likedIt: "Liked it",
  okay: "It was okay",
  notForMe: "Not for me",
} as const;

function lineText(line: HistoryLine): string {
  switch (line.kind) {
    case "shelved":
      return `${line.title} is in ${CATEGORY_LABELS[line.category]}`;
    case "finished":
      return `You finished ${line.title}`;
    case "rated":
      return `You rated ${line.title}: ${RATING_LABELS[line.rating]}`;
  }
}

async function readSections(childId: string) {
  try {
    const [picks, interests, history] = await Promise.all([
      listApprovedPicksForChild(childId),
      getInterestProfileForChild(childId),
      listShelfHistoryForChild(childId),
    ]);
    return { picks, interests, history };
  } catch (err) {
    logUnexpectedError("childDashboard", err);
    return null;
  }
}

function RetryMessage() {
  return (
    <section className={dashboard.section}>
      <p role="alert">{LOAD_FAILED}</p>
      {/* A full page load, so the server reads again. */}
      <a className={styles.secondary} href={CHILD_HOME_PATH}>
        Try again
      </a>
    </section>
  );
}

type Sections = NonNullable<Awaited<ReturnType<typeof readSections>>>;

function RecommendedPicks({ picks }: Pick<Sections, "picks">) {
  return (
    <section
      className={`${dashboard.section} ${dashboard.picksSection}`}
      aria-labelledby="picks"
    >
      <h2 id="picks">Recommended for You</h2>
      {picks.length > 0 ? (
        <ul className={`${dashboard.list} ${dashboard.picks}`}>
          {picks.map(({ bookId, title, author }) => (
            <li key={bookId}>
              <Link
                className={dashboard.pick}
                href={CHILD_RECOMMENDATIONS_PATH}
                prefetch={false}
              >
                <strong>{title}</strong>
                {author}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p>{NO_PICKS}</p>
      )}
    </section>
  );
}

function Interests({ interests }: Pick<Sections, "interests">) {
  return (
    <section className={dashboard.section} aria-labelledby="interests">
      <h2 id="interests">My Interests</h2>
      {interests.length >= CHART_MINIMUM ? (
        <RadarChart interests={interests} />
      ) : interests.length > 0 ? (
        <ul className={dashboard.list}>
          {interests.map(({ key, label }) => (
            <li key={key}>{interestName(label)}</li>
          ))}
        </ul>
      ) : (
        <p>{NO_INTERESTS}</p>
      )}
    </section>
  );
}

function ShelfHistory({ history }: Pick<Sections, "history">) {
  const groups = history.filter((group) => group.lines.length > 0);
  return (
    <section className={dashboard.section} aria-labelledby="history">
      <h2 id="history">My Shelf History</h2>
      {/* Scrolls in place so the page does not; focusable for keyboard scrolling. */}
      <div className={dashboard.history} tabIndex={0}>
        {groups.length > 0 ? (
          groups.map(({ group, lines }) => (
            <div key={group}>
              <h3>{GROUP_LABELS[group]}</h3>
              <ul className={dashboard.list}>
                {lines.map((line) => (
                  <li key={`${line.kind}:${line.bookId}`}>{lineText(line)}</li>
                ))}
              </ul>
            </div>
          ))
        ) : (
          <p>{NO_HISTORY}</p>
        )}
      </div>
    </section>
  );
}

export default async function ChildHomePage() {
  const session = await requireChild();
  if (!session.ok) {
    if (session.error.code === "NOT_SIGNED_IN") redirect(CHILD_SIGN_IN_PATH);
    notFound();
  }
  // The child is the session's: no child ID is ever in the address or the request.
  const { childId } = session.data;
  const child = await getChildDisplay(childId);
  if (!child) notFound();
  const sections = await readSections(childId);

  return (
    <main className={dashboard.home}>
      {/* Top right of the page for now; issue #171 sets the shared layout. */}
      <div className={dashboard.signOut}>
        <SignOutButton />
      </div>
      {/* This order is the narrow screen's; a wide one places the columns by class. */}
      <div className={`${dashboard.column} ${dashboard.profile}`}>
        <Image
          className={dashboard.avatar}
          src={avatarSrc(child.avatar)}
          alt=""
          width={192}
          height={192}
        />
        <h1 className={styles.nickname}>{child.nickname}</h1>
        <Link
          className={styles.primary}
          href={CHILD_SHELF_PATH}
          prefetch={false}
        >
          My Shelf
        </Link>
        <Link
          className={styles.primary}
          href={CHILD_RECOMMENDATIONS_PATH}
          prefetch={false}
        >
          My recommendations
        </Link>
        {isRulesQuizAvailable() && <StartRecommendationQuizButton />}
      </div>
      {sections && (
        <div className={`${dashboard.column} ${dashboard.shelfColumn}`}>
          <RecommendedPicks picks={sections.picks} />
          <ShelfHistory history={sections.history} />
        </div>
      )}
      <div className={`${dashboard.column} ${dashboard.interestsColumn}`}>
        {sections ? (
          <Interests interests={sections.interests} />
        ) : (
          <RetryMessage />
        )}
      </div>
    </main>
  );
}
