import {
  AVATAR_KEYS,
  avatarSrc,
  type AvatarKey,
} from "@/server/accounts-family/avatars";
import { REPORT_REASON_LABELS } from "@/shared/accounts-family/book-report";
import type { ChildDataSnapshot } from "@/shared/accounts-family/child-data";
import {
  DECLINE_REASON_LABELS,
  REACTION_LABELS,
} from "@/shared/recommendation/reactions";

type ChildDataRecord = Record<string, unknown>;
type RecordValue = ChildDataRecord[string];

const FIELD_LABELS: Record<string, string> = {
  acknowledgedAt: "Privacy notice acknowledged at",
  at: "Signed in at",
  avatar: "Profile character",
  bookId: "Book",
  bookIds: "Recommended books",
  category: "Shelf section",
  childId: "Internal child ID",
  reaction: "Reaction",
  revokeMethod: "Revocation method",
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
  if (value && typeof value === "object") return JSON.stringify(value);

  const text = String(value);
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

const FIELD_PURPOSES: Record<string, string> = {
  acknowledgedAt:
    "When a parent acknowledged the privacy notice, recorded to show when the consent process began.",
  age: "The age you entered to help recommend suitable books.",
  at: "When the child signed in, recorded to manage account activity.",
  avatar: "A character the child can use instead of a photo.",
  bookId: "The catalog book this record is about.",
  bookIds: "Books suggested so a parent can review the batch.",
  category: "Where the child keeps the book on their shelf.",
  childId:
    "The app uses this ID to link the child's records without a real name.",
  comment: "What the parent told us about the reported book.",
  confirmBy:
    "When the consent request expires, so the family knows when to start again.",
  confirmedAt: "When the recorded confirmation was given.",
  createdAt: "When this record was made, to show its history.",
  declineReason:
    "Why the child passed on a book, used to improve later recommendations.",
  endsAt: "When the sign-in session ends.",
  favoriteBookIds: "Favorites used to help find books the child may like.",
  flag: "Whether we flagged the note for a human safety review.",
  grade: "The grade you entered to help choose suitable recommendations.",
  handoffDeadline:
    "When the batch is ready for the child if nobody confirms it first.",
  interests: "Topics the child selected to help choose recommendations.",
  kind: "The kind of event this record tracks.",
  lastActiveAt:
    "When the child last used the session, recorded to manage inactivity.",
  lastSeenAt: "When the last session check was recorded.",
  method: "How the parent confirmed consent.",
  movedAt: "When the book last moved to another shelf section.",
  nickname: "The name shown to the child in the app.",
  note: "The parent's reason or context for a suggested book.",
  noticeVersion: "Which version of the privacy notice was shown.",
  ratedAt: "When the child recorded this rating.",
  reactedAt: "When the child responded to the suggestion.",
  reaction: "The child's response, used to improve later recommendations.",
  readingLevelScale: "The scale used to interpret the optional reading level.",
  readingLevelValue:
    "An optional reading level used to match books to the child.",
  reason: "Why the parent reported the book or the app recorded this event.",
  releasedAt: "When the recommendation became available to the child.",
  removedBookIds:
    "Books a parent removed so they would not be shown to the child.",
  reportedAt: "When the book was reported.",
  revokeMethod: "How a parent withdrew consent.",
  revokedAt: "When consent was withdrawn.",
  savedAt: "When the note was saved.",
  seenAt: "When the child saw the notice.",
  source: "How these books were selected.",
  status: "The current stage of the recorded process.",
  suggestedAt: "When the parent suggested the book.",
  supersededAt:
    "When a newer note replaced this flagged note, retained for review.",
  text: "Context a parent entered to support the child's reading.",
  username: "The name the child uses to sign in.",
  value: "What the child thought of a book they finished.",
};

function fieldPurpose(categoryKey: string, key: string) {
  if (key === "confirmedAt" && categoryKey === "shelf") {
    return "When a parent confirmed that the child finished the book.";
  }
  if (key === "createdAt" && categoryKey === "reports") {
    return "When the exclusion began keeping this book out of the child's results.";
  }
  return Object.hasOwn(FIELD_PURPOSES, key)
    ? FIELD_PURPOSES[key]
    : "Part of the record described above.";
}

function bookRecordSummary(
  categoryKey: string,
  record: ChildDataRecord,
  title: string,
): string {
  if (categoryKey === "shelf") {
    return `${title} (${"confirmedAt" in record ? "finish confirmed" : "shelf entry"})`;
  }
  if (categoryKey === "reports") {
    return `${title} (${record.kind === "report" ? "report" : "exclusion"})`;
  }
  return title;
}

export function buildChildDataReport(snapshot: ChildDataSnapshot) {
  return snapshot.categories.map((category) => {
    let batchNumber = 0;
    const fields = new Map<string, { label: string; explanation: string }>();
    const records = category.records.map((record) => {
      const heading =
        category.key === "recommendations" && "bookIds" in record
          ? `Recommendation batch ${String(++batchNumber)}`
          : recordHeading(category.key, record, snapshot.bookTitles);
      const summary =
        typeof record.bookId === "string"
          ? bookRecordSummary(
              category.key,
              record,
              bookTitle(record.bookId, snapshot.bookTitles),
            )
          : category.key === "recommendations"
            ? heading
            : null;
      const values =
        category.key === "identity" && "nickname" in record
          ? { ...record, childId: snapshot.childId }
          : record;
      const rows = Object.entries(values).map(([key, value]) => {
        const label = formatFieldLabel(category.key, key);
        if (!fields.has(key)) {
          fields.set(key, {
            label,
            explanation: fieldPurpose(category.key, key),
          });
        }
        return {
          key,
          label,
          value: formatRecordValue(
            category.key,
            key,
            value,
            snapshot.bookTitles,
          ),
          avatar:
            key === "avatar" && typeof value === "string" && isAvatarKey(value)
              ? avatarSrc(value)
              : null,
        };
      });
      return { heading, summary, rows };
    });
    return {
      key: category.key,
      label: category.label,
      purpose: category.purpose,
      empty: category.notCollected
        ? "BookBuddies does not collect this information yet, so there are no records to show."
        : "No records.",
      fields: [...fields.values()],
      records,
    };
  });
}

export type ChildDataReport = ReturnType<typeof buildChildDataReport>;
