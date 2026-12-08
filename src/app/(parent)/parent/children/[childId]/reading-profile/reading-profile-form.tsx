"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type SubmitEvent } from "react";
import { ActionRow } from "@/app/_components/action-row";
import { buttonClass } from "@/app/_components/buttons";
import type { PickerBook } from "@/server/catalog/books";
import { SAVE_OUTCOME_UNKNOWN_MESSAGE } from "@/shared/recommendation/reading-profile";
import { saveReadingProfile } from "./actions";
import { FavoriteBookPicker } from "./favorite-book-picker";
import { onboardingCompletePath, PARENT_HOME_PATH } from "./paths";
import {
  firstErrorCode,
  READING_PROFILE_MESSAGES,
  readingProfileSchema,
} from "./schema";
import styles from "./reading-profile.module.css";

type InterestOption = { key: string; label: string };

// Placeholder notice, to be replaced by the client's text (design/rec.md, Components).
// One small component, so swapping in the real notice changes nothing else.
function PrivacyNoticeBlock({
  privacyNoticeUrl,
  agreed,
  onAgreedChange,
}: {
  privacyNoticeUrl: string;
  agreed: boolean;
  onAgreedChange: (agreed: boolean) => void;
}) {
  return (
    <section className={styles.notice} aria-labelledby="notice-heading">
      <h2 id="notice-heading">Privacy notice</h2>
      <p>
        We collect your child’s reading interests and favorite books. We use
        them only to recommend books. You can review and delete them at any
        time. Read the full{" "}
        {/* Opens in a new tab, so the parent's choices stay on this page. Same
            location as the Add a child form. */}
        <a href={privacyNoticeUrl} target="_blank" rel="noopener noreferrer">
          privacy notice
        </a>
        .
      </p>
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={agreed}
          onChange={(event) => {
            onAgreedChange(event.target.checked);
          }}
        />
        I have read this notice and agree to share this information about my
        child
      </label>
    </section>
  );
}

export function ReadingProfileForm({
  childId,
  interests,
  privacyNoticeUrl,
}: {
  childId: string;
  interests: InterestOption[];
  privacyNoticeUrl: string;
}) {
  const inFlight = useRef(false);
  const router = useRouter();
  // Every selection lives here, so it survives a failed save (5a). The favorite books
  // keep their title and author, so the list needs no read (design/rec.md).
  const [chosenInterests, setChosenInterests] = useState<string[]>([]);
  const [chosenBooks, setChosenBooks] = useState<PickerBook[]>([]);
  // Held in the form only and never stored: consent is already recorded by PAR.
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 1a: another tab or parent saved first, or a retry after OUTCOME_UNKNOWN found the
  // first save applied. The form then says so, links home and does not save again.
  const [alreadySaved, setAlreadySaved] = useState(false);

  const toggle = (list: string[], value: string) =>
    list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

  async function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || !agreed || alreadySaved) return;
    const input = {
      childId,
      interests: chosenInterests,
      favoriteBookIds: chosenBooks.map((book) => book.id), // the IDs only
    };
    const parsed = readingProfileSchema.safeParse(input);
    if (!parsed.success) {
      setError(READING_PROFILE_MESSAGES[firstErrorCode(parsed.error)]);
      return;
    }
    setError(null);
    inFlight.current = true;
    setSubmitting(true);
    try {
      const result = await saveReadingProfile(input);
      if (result.ok) {
        router.push(onboardingCompletePath(childId)); // step 6
        return;
      }
      inFlight.current = false;
      if (result.error.code === "ONBOARDING_ALREADY_COMPLETE") {
        setError(null);
        setAlreadySaved(true);
        return;
      }
      setError(
        result.error.errorId
          ? `${result.error.message} (Error ID: ${result.error.errorId})`
          : result.error.message,
      );
    } catch {
      // The call may have failed after the save ran, so this is not "nothing was saved".
      inFlight.current = false;
      setError(SAVE_OUTCOME_UNKNOWN_MESSAGE);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={(event) => {
        void onSubmit(event);
      }}
    >
      <h1>Reading profile</h1>
      <p className={styles.hint}>
        Choose what your child likes to read. Everything here is optional.
      </p>

      <fieldset>
        <legend>Reading interests</legend>
        {interests.map((option) => (
          <label key={option.key} className={styles.check}>
            <input
              type="checkbox"
              checked={chosenInterests.includes(option.key)}
              onChange={() => {
                setChosenInterests((list) => toggle(list, option.key));
              }}
            />
            {option.label}
          </label>
        ))}
      </fieldset>

      <FavoriteBookPicker
        childId={childId}
        chosen={chosenBooks}
        onChosenChange={setChosenBooks}
      />

      <PrivacyNoticeBlock
        privacyNoticeUrl={privacyNoticeUrl}
        agreed={agreed}
        onAgreedChange={setAgreed}
      />

      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
      {alreadySaved ? (
        <p className={styles.error} role="alert">
          This reading profile has already been saved.{" "}
          <Link href={PARENT_HOME_PATH}>Back to home</Link>
        </p>
      ) : null}

      <ActionRow
        main={
          <button
            type="submit"
            className={buttonClass("primary")}
            disabled={submitting || !agreed || alreadySaved}
          >
            {submitting ? "Saving…" : "Save"}
          </button>
        }
      />
    </form>
  );
}
