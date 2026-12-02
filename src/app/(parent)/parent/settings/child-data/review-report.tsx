import Image from "next/image";
import type { ReactNode } from "react";
import {
  AVATAR_KEYS,
  avatarSrc,
  type AvatarKey,
} from "@/server/accounts-family/avatars";
import { REPORT_REASON_LABELS } from "@/shared/accounts-family/book-report";
import type {
  ChildDataCategory,
  ChildDataSnapshot,
} from "@/shared/accounts-family/child-data";
import {
  DECLINE_REASON_LABELS,
  REACTION_LABELS,
} from "@/shared/recommendation/reactions";
import styles from "./review-child-data.module.css";

type ChildDataRecord = Record<string, unknown>;
type RecordValue = ChildDataRecord[string];

const FIELD_LABELS: Record<string, string> = {
  at: "Signed in at",
  avatar: "Profile character",
  bookId: "Book",
  bookIds: "Recommended books",
  category: "Shelf section",
  childId: "Child",
  comment: "Parent's comment",
  confirmBy: "Confirmation deadline",
  confirmedAt: "Confirmed at",
  createdAt: "Recorded at",
  declineReason: "Reason for declining",
  endsAt: "Session ends at",
  favoriteBookIds: "Favorite books",
  flag: "Safety check",
  grade: "Grade",
  handoffDeadline: "Parent review deadline",
  interests: "Interests",
  kind: "Record type",
  lastActiveAt: "Last active at",
  lastSeenAt: "Last seen at",
  method: "Consent method",
  movedAt: "Moved at",
  nickname: "Nickname",
  note: "Parent's note",
  noticeVersion: "Privacy notice version",
  reactedAt: "Responded at",
  readingLevelScale: "Reading-level scale",
  readingLevelValue: "Reading level",
  reason: "Reason",
  releasedAt: "Shared with child at",
  removedBookIds: "Books removed by a parent",
  reportedAt: "Reported at",
  revokedAt: "Revoked at",
  savedAt: "Saved at",
  seenAt: "Seen at",
  source: "Recommendation source",
  status: "Status",
  suggestedAt: "Suggested at",
  text: "Note",
  username: "Sign-in username",
};

const SHELF_LABELS: Record<string, string> = {
  readingNow: "Reading Now",
  wantToRead: "Want to Read",
  maybeLater: "Maybe Later",
  finished: "Finished",
};

const RATING_LABELS: Record<string, string> = {
  lovedIt: "Loved it",
  likedIt: "Liked it",
  okay: "It was okay",
  notForMe: "Not for me",
};

const BATCH_STATUS_LABELS: Record<string, string> = {
  pending: "Waiting for parent review",
  released: "Shared with the child",
  empty: "No books left after parent review",
};

const REPORT_STATUS_LABELS: Record<string, string> = {
  open: "Open",
  blocked: "Book blocked",
  discarded: "Discarded",
};

const FLAG_LABELS: Record<string, string> = {
  none: "No safety concern flagged",
  flagged: "Flagged for human review",
  check_not_run: "Safety check did not run",
};

const NOTIFICATION_LABELS: Record<string, string> = {
  "book-removed": "Book removed from the shelf",
  "finish-declined": "Finish not confirmed",
};

const DATE_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  year: "numeric",
  month: "long",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "UTC",
});

function humanize(value: string): string {
  const words = value
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[-_]/g, " ")
    .trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "None";
}

function lookupLabel(labels: Record<string, string>, value: string): string {
  return Object.prototype.hasOwnProperty.call(labels, value)
    ? labels[value]
    : humanize(value);
}

function bookTitle(bookId: string, bookTitles: Record<string, string>): string {
  return Object.prototype.hasOwnProperty.call(bookTitles, bookId)
    ? bookTitles[bookId]
    : "Title unavailable (the book is no longer in the catalog)";
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : `${DATE_FORMATTER.format(date)} UTC`;
}

export function formatFieldLabel(categoryKey: string, key: string): string {
  if (categoryKey === "ratings" && key === "value") return "Rating";
  return FIELD_LABELS[key] ?? humanize(key);
}

/** Converts stored values into the words parents see without changing the export. */
export function formatRecordValue(
  categoryKey: string,
  key: string,
  value: RecordValue,
  bookTitles: Record<string, string>,
): string {
  if (value === null || value === undefined) return "Not recorded";
  if (key === "bookId" && typeof value === "string") {
    return bookTitle(value, bookTitles);
  }
  if (
    (key === "bookIds" ||
      key === "favoriteBookIds" ||
      key === "removedBookIds") &&
    Array.isArray(value)
  ) {
    return value.length
      ? value.map((bookId) => bookTitle(String(bookId), bookTitles)).join(", ")
      : "None";
  }
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) {
    return value.length
      ? value
          .map((item) =>
            typeof item === "string" && key === "interests"
              ? humanize(item)
              : String(item),
          )
          .join(", ")
      : "None";
  }
  if (typeof value === "object") return JSON.stringify(value);
  if (
    typeof value !== "string" &&
    typeof value !== "number" &&
    typeof value !== "bigint"
  ) {
    return "Not recorded";
  }

  const text = typeof value === "string" ? value : value.toString();
  if (key === "avatar") return "Selected character";
  if (key === "reaction") return lookupLabel(REACTION_LABELS, text);
  if (key === "declineReason") {
    return lookupLabel(DECLINE_REASON_LABELS, text);
  }
  if (key === "source") {
    return text === "rules" ? "BookBuddies' reading rules" : humanize(text);
  }
  if (key === "status") {
    return lookupLabel(
      categoryKey === "reports" ? REPORT_STATUS_LABELS : BATCH_STATUS_LABELS,
      text,
    );
  }
  if (key === "category") return lookupLabel(SHELF_LABELS, text);
  if (key === "value" && categoryKey === "ratings") {
    return lookupLabel(RATING_LABELS, text);
  }
  if (key === "reason" && categoryKey === "reports") {
    return lookupLabel(REPORT_REASON_LABELS, text);
  }
  if (key === "flag") return lookupLabel(FLAG_LABELS, text);
  if (key === "kind") {
    if (categoryKey === "reports") {
      return text === "report" ? "Book report" : "Book exclusion";
    }
    if (categoryKey === "notifications") {
      return lookupLabel(NOTIFICATION_LABELS, text);
    }
  }
  if (key === "method" && text === "email-plus") {
    return "Email confirmation";
  }
  if (
    key === "at" ||
    key === "confirmBy" ||
    key === "handoffDeadline" ||
    key.endsWith("At")
  ) {
    return formatDate(text);
  }
  return text;
}

const FIELD_EXPLANATIONS: Record<string, string> = {
  nickname:
    "The name your child sees in BookBuddies. It identifies their account without needing their real name.",
  avatar:
    "The profile character chosen for your child to personalize their account.",
  username:
    "The name your child uses to sign in. Their password and password hash are not part of this report.",
  age: "Your child's age, used to choose books in a suitable age range.",
  grade:
    "Your child's grade, used with age and reading level to guide book choices.",
  readingLevelScale:
    "The system used to describe your child's reading level, such as Lexile.",
  readingLevelValue:
    "The reading level you entered, used to match books at a suitable level of challenge.",
  interests:
    "Topics selected for your child, used to recommend books that match what they enjoy.",
  favoriteBookIds:
    "Books chosen as favorites, used to understand reading tastes and recommend similar books.",
  text: "A note you wrote about your child's reading to provide context for recommendations.",
  flag: "Shows whether BookBuddies flagged this note for a safety review.",
  bookIds: "The books included in this recommendation batch.",
  source: "How BookBuddies created this set of recommendations.",
  createdAt: "When this record was created, so you can understand its history.",
  handoffDeadline:
    "The deadline for reviewing the recommendations before they can be shared.",
  removedBookIds:
    "Books you removed before the remaining recommendations were shared.",
  releasedAt: "When the recommendations became visible to your child.",
  bookId:
    "The catalog title links this record to the right book, so you can see exactly which book it concerns.",
  declineReason:
    "The reason given for declining the book, used to improve future recommendations.",
  reactedAt: "When your child responded to the recommended book.",
  reaction: "Your child's response, used to improve future recommendations.",
  category: "The shelf section where this book is kept.",
  movedAt: "When the book was placed in this shelf section.",
  confirmedAt:
    "When you confirmed that your child finished this book, forming their reading history.",
  value:
    "Your child's rating for the book, used to understand what they enjoyed.",
  ratedAt: "When your child rated the book.",
  at: "When your child signed in, used for account security and sign-in history.",
  endsAt: "When this sign-in session ends.",
  lastSeenAt: "When BookBuddies last checked this session.",
  lastActiveAt: "The most recent activity that kept this session open.",
  reason:
    "The concern selected when this book was reported, used for its review.",
  comment:
    "Additional detail supplied with the book report to help reviewers understand the concern.",
  reportedAt: "When the concern about this book was reported.",
  seenAt: "When your child saw the notification.",
  method: "How your consent to the privacy notice was recorded.",
  noticeVersion: "The version of the privacy notice you acknowledged.",
  acknowledgedAt: "When you acknowledged the privacy notice.",
  confirmBy: "The deadline for confirming your consent.",
  revokedAt: "When consent was revoked, if that happened.",
  note: "The context you added with this book suggestion.",
  suggestedAt: "When you suggested this book.",
};

const CATEGORY_FIELD_EXPLANATIONS: Record<string, Record<string, string>> = {
  identity: {
    createdAt: "When this child account or reading identity was added.",
  },
  notes: { savedAt: "When you saved this note." },
  recommendations: {
    status:
      "Whether this recommendation batch is waiting for review or has been shared with your child.",
  },
  reports: {
    kind: "Shows whether this record is a concern about a book or an exclusion from recommendations.",
    status: "The current review status of this book report.",
  },
  notifications: {
    kind: "The book-related event that caused this notification.",
  },
  consent: {
    status: "The current state of this consent record.",
    confirmedAt: "When you confirmed your consent.",
  },
};

function ownValue(
  values: Record<string, string>,
  key: string,
): string | undefined {
  return Object.prototype.hasOwnProperty.call(values, key)
    ? values[key]
    : undefined;
}

export function explainField(category: ChildDataCategory, key: string): string {
  const categoryFields = Object.prototype.hasOwnProperty.call(
    CATEGORY_FIELD_EXPLANATIONS,
    category.key,
  )
    ? CATEGORY_FIELD_EXPLANATIONS[category.key]
    : undefined;
  const categoryExplanation = categoryFields
    ? ownValue(categoryFields, key)
    : undefined;
  return (
    categoryExplanation ??
    ownValue(FIELD_EXPLANATIONS, key) ??
    `This is part of the ${category.label.toLowerCase()} record. ${category.purpose}`
  );
}

function isAvatarKey(value: string): value is AvatarKey {
  return (AVATAR_KEYS as readonly string[]).includes(value);
}

function recordHeading(
  categoryKey: string,
  record: ChildDataRecord,
  bookTitles: Record<string, string>,
): string {
  const referencedBook =
    typeof record.bookId === "string"
      ? `: ${bookTitle(record.bookId, bookTitles)}`
      : "";

  switch (categoryKey) {
    case "identity":
      return "nickname" in record ? "Child account" : "Reading identity";
    case "profile":
      return "Reading profile";
    case "notes":
      return "Parent note";
    case "ratings":
      return `Rating${referencedBook}`;
    case "usage":
      return "at" in record ? "Sign-in" : "Session activity";
    case "reports":
      return `${record.kind === "report" ? "Book report" : "Book exclusion"}${referencedBook}`;
    case "notifications":
      return `Notification${referencedBook}`;
    case "consent":
      return "Consent record";
    case "suggestions":
      return `Book suggestion${referencedBook}`;
    case "shelf":
      return `${"confirmedAt" in record ? "Finished-book confirmation" : "Shelf entry"}${referencedBook}`;
    case "recommendations":
      return `Reaction${referencedBook}`;
    default:
      return "Record";
  }
}

function RecordTable({
  category,
  record,
  heading,
  bookTitles,
}: {
  category: ChildDataCategory;
  record: ChildDataRecord;
  heading: string;
  bookTitles: Record<string, string>;
}) {
  return (
    <article className={styles.record}>
      <div
        className={styles.tableScroll}
        role="region"
        aria-label={`${category.label}: ${heading}`}
        tabIndex={0}
      >
        <table>
          <caption>{heading}</caption>
          <thead>
            <tr>
              <th scope="col">Information</th>
              <th scope="col">What it means and why we keep it</th>
              <th scope="col">Value</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(record).map(([key, value]) => (
              <tr key={key}>
                <th scope="row">{formatFieldLabel(category.key, key)}</th>
                <td>{explainField(category, key)}</td>
                <td>
                  {key === "avatar" &&
                  typeof value === "string" &&
                  isAvatarKey(value) ? (
                    <span className={styles.avatarValue}>
                      <Image
                        src={avatarSrc(value)}
                        alt="Child's selected character"
                        width={72}
                        height={72}
                        sizes="72px"
                        data-avatar={value}
                      />
                      <span>Selected character</span>
                    </span>
                  ) : (
                    formatRecordValue(category.key, key, value, bookTitles)
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </article>
  );
}

function CategoryRecords({
  category,
  bookTitles,
}: {
  category: ChildDataCategory;
  bookTitles: Record<string, string>;
}): ReactNode {
  if (category.key === "recommendations") {
    const batches = category.records.filter((record) => "bookIds" in record);
    const reactions = category.records.filter((record) => "reaction" in record);
    return (
      <>
        {batches.length > 0 && (
          <section
            className={styles.recordGroup}
            aria-labelledby="batch-records"
          >
            <h4 id="batch-records">Recommendation batches</h4>
            {batches.map((record, index) => (
              <RecordTable
                key={index}
                category={category}
                record={record}
                heading={`Recommendation batch ${String(index + 1)}`}
                bookTitles={bookTitles}
              />
            ))}
          </section>
        )}
        {reactions.length > 0 && (
          <section
            className={styles.recordGroup}
            aria-labelledby="reaction-records"
          >
            <h4 id="reaction-records">Recommendation reactions</h4>
            {reactions.map((record, index) => (
              <RecordTable
                key={index}
                category={category}
                record={record}
                heading={recordHeading(category.key, record, bookTitles)}
                bookTitles={bookTitles}
              />
            ))}
          </section>
        )}
      </>
    );
  }

  return category.records.map((record, index) => (
    <RecordTable
      key={index}
      category={category}
      record={record}
      heading={recordHeading(category.key, record, bookTitles)}
      bookTitles={bookTitles}
    />
  ));
}

export function ChildDataReport({
  snapshot,
  childNickname,
}: {
  snapshot: ChildDataSnapshot;
  childNickname: string;
}) {
  return (
    <article className={styles.report}>
      <header className={styles.reportHeader}>
        <p className={styles.eyebrow}>BookBuddies privacy report</p>
        <h2 id="stored-information-title" tabIndex={-1}>
          Stored information
        </h2>
        <p className={styles.reportIntro}>
          Information BookBuddies holds for <b>{childNickname}</b>, with a
          plain-language explanation of each item.
        </p>
        <p className={styles.generatedAt}>
          Report created {formatDate(snapshot.generatedAt)}
        </p>
      </header>

      <div className={styles.categoryList}>
        {snapshot.categories.map((category) => {
          const titleId = `category-${category.key}`;
          return (
            <section
              className={styles.category}
              key={category.key}
              aria-labelledby={titleId}
              data-category={category.key}
            >
              <div className={styles.categoryHeading}>
                <h3 id={titleId}>{category.label}</h3>
                <p>{category.purpose}</p>
              </div>
              {category.records.length ? (
                <CategoryRecords
                  category={category}
                  bookTitles={snapshot.bookTitles}
                />
              ) : (
                <p className={styles.empty}>
                  {category.notCollected
                    ? "BookBuddies does not collect this information yet, so there are no records to show."
                    : "No records."}
                </p>
              )}
            </section>
          );
        })}
      </div>

      <footer className={styles.reportFooter}>
        <h3>Keeping this report safe</h3>
        <p>
          The downloaded report contains the same information shown here. Store
          it somewhere private and delete it when you no longer need it.
        </p>
        <p>
          The report is a self-contained HTML document with selectable text. It
          works without an internet connection; use your browser&apos;s Print
          command to save a copy as a PDF.
        </p>
      </footer>
    </article>
  );
}
