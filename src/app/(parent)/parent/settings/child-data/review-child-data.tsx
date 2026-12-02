"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState, type SubmitEvent } from "react";
import { flushSync } from "react-dom";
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
import {
  exportChildData,
  reviewChildData,
} from "@/app/(parent)/parent/settings/child-data/actions";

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

function RecordCard({
  categoryKey,
  record,
  heading,
  bookTitles,
  nested = false,
}: {
  categoryKey: string;
  record: ChildDataRecord;
  heading: string;
  bookTitles: Record<string, string>;
  nested?: boolean;
}) {
  const Heading = nested ? "h5" : "h4";
  return (
    <article>
      <Heading>{heading}</Heading>
      <dl>
        {Object.entries(record).map(([key, value]) => (
          <div key={key}>
            <dt>{formatFieldLabel(categoryKey, key)}</dt>
            <dd>
              {key === "avatar" &&
              typeof value === "string" &&
              isAvatarKey(value) ? (
                <Image
                  src={avatarSrc(value)}
                  alt="Child's selected character"
                  width={96}
                  height={96}
                />
              ) : (
                formatRecordValue(categoryKey, key, value, bookTitles)
              )}
            </dd>
          </div>
        ))}
      </dl>
    </article>
  );
}

function CategoryRecords({
  category,
  bookTitles,
}: {
  category: ChildDataCategory;
  bookTitles: Record<string, string>;
}) {
  if (category.key === "recommendations") {
    const batches = category.records.filter((record) => "bookIds" in record);
    const reactions = category.records.filter((record) => "reaction" in record);
    return (
      <>
        {batches.length > 0 && (
          <section>
            <h4>Recommendation batches</h4>
            <p>
              Each batch is a set of books suggested for your child. Books
              waiting for parent review have not been shared with your child
              yet.
            </p>
            {batches.map((record, index) => (
              <RecordCard
                key={index}
                categoryKey={category.key}
                record={record}
                heading={`Recommendation batch ${String(index + 1)}`}
                bookTitles={bookTitles}
                nested
              />
            ))}
          </section>
        )}
        {reactions.length > 0 && (
          <section>
            <h4>Recommendation reactions</h4>
            <p>
              These are your child&apos;s responses to suggested books.
              BookBuddies learns from reactions and any reasons for declining a
              book to improve future recommendations.
            </p>
            {reactions.map((record, index) => (
              <RecordCard
                key={index}
                categoryKey={category.key}
                record={record}
                heading={recordHeading(category.key, record, bookTitles)}
                bookTitles={bookTitles}
                nested
              />
            ))}
          </section>
        )}
      </>
    );
  }

  return category.records.map((record, index) => (
    <RecordCard
      key={index}
      categoryKey={category.key}
      record={record}
      heading={recordHeading(category.key, record, bookTitles)}
      bookTitles={bookTitles}
    />
  ));
}

export function ReviewChildData({
  children,
}: {
  children: { id: string; nickname: string }[];
}) {
  const selectorId = useId();
  const [childId, setChildId] = useState(
    children.length === 1 ? children[0].id : "",
  );
  const [snapshot, setSnapshot] = useState<ChildDataSnapshot | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const selection = useRef(0);
  const inFlight = useRef(false);
  const reviewForm = useRef<HTMLFormElement>(null);

  useEffect(() => {
    function clearReview() {
      selection.current++;
      reviewForm.current?.reset();
      // Clear the revealed records before the browser can freeze this document.
      flushSync(() => {
        setSnapshot(null);
        setMessage("");
      });
    }

    function clearRestoredReview(event: PageTransitionEvent) {
      if (event.persisted) clearReview();
    }

    window.addEventListener("pagehide", clearReview);
    window.addEventListener("pageshow", clearRestoredReview);
    return () => {
      window.removeEventListener("pagehide", clearReview);
      window.removeEventListener("pageshow", clearRestoredReview);
    };
  }, []);

  async function submit(
    event: SubmitEvent<HTMLFormElement>,
    intent: "review" | "export",
  ) {
    event.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setMessage("");
    if (intent === "review") setSnapshot(null);
    const request = selection.current;
    const form = event.currentTarget;
    const entry = new FormData(form).get("password");
    const password = typeof entry === "string" ? entry : "";
    form.reset();
    try {
      const result = await (
        intent === "review" ? reviewChildData : exportChildData
      )({ childId, password });
      if (request !== selection.current) return;
      if (!result.ok) {
        if (
          result.error.code !== "EXPORT_FAILED" &&
          result.error.code !== "EXPORT_UNAVAILABLE"
        ) {
          setSnapshot(null);
        }
        setMessage(result.error.message);
        return;
      }
      setSnapshot(JSON.parse(result.data) as ChildDataSnapshot);
      if (intent === "export") {
        const url = URL.createObjectURL(
          new Blob([result.data], { type: "application/json" }),
        );
        const link = document.createElement("a");
        link.href = url;
        link.download = "bookbuddies-child-data.json";
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => {
          URL.revokeObjectURL(url);
        }, 0);
      }
    } catch {
      if (request === selection.current)
        setMessage("We couldn't complete the request. Try again.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <>
      <p>
        Confirm your password to see what information we store for a child and
        why. The download contains the same information in a machine-readable
        file.
      </p>
      <label htmlFor={selectorId}>Child</label>{" "}
      <select
        id={selectorId}
        value={childId}
        onChange={(event) => {
          selection.current++;
          setChildId(event.target.value);
          setSnapshot(null);
          setMessage("");
        }}
      >
        <option value="">Choose a child</option>
        {children.map(({ id, nickname }) => (
          <option key={id} value={id}>
            {nickname}
          </option>
        ))}
      </select>
      <form
        key={childId}
        ref={reviewForm}
        onSubmit={(event) => void submit(event, "review")}
      >
        <p>
          <label>
            Your password{" "}
            <input
              type="password"
              name="password"
              autoComplete="current-password"
              required
              maxLength={128}
            />
          </label>
        </p>
        <button disabled={busy || !childId}>Review data</button>
      </form>
      {message && <p role="alert">{message}</p>}
      {busy && <p role="status">Checking your request…</p>}
      {snapshot && (
        <>
          <h2>Stored information</h2>
          {snapshot.categories.map((category) => (
            <section key={category.key}>
              <h3>{category.label}</h3>
              <p>{category.purpose}</p>
              {category.records.length ? (
                <CategoryRecords
                  category={category}
                  bookTitles={snapshot.bookTitles}
                />
              ) : (
                <p>
                  {category.notCollected
                    ? "BookBuddies does not collect this information yet, so there are no records to show."
                    : "No records."}
                </p>
              )}
            </section>
          ))}
          <form onSubmit={(event) => void submit(event, "export")}>
            <h2>Download a copy</h2>
            <p>
              <label>
                Confirm your password{" "}
                <input
                  type="password"
                  name="password"
                  autoComplete="current-password"
                  required
                  maxLength={128}
                />
              </label>
            </p>
            <button disabled={busy}>Download child data</button>
          </form>
        </>
      )}
    </>
  );
}
