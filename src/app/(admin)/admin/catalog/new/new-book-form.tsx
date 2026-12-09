"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type SubmitEvent } from "react";
import {
  buildNewBookSchema,
  newBookErrorMessage,
  newBookErrorOf,
} from "@/shared/catalog/new-book-schema";
import { TAG_LISTS } from "@/shared/catalog/tags";
import { BookFields, type FieldError, type FormState } from "./book-fields";
import { addCatalogBook } from "./actions";
import styles from "./new-book.module.css";

const CATALOG_PATH = "/admin/catalog";

const EMPTY: FormState = {
  title: "",
  author: "",
  year: "",
  isbn: "",
  noIsbn: false,
  genres: [],
  subjects: [],
  moods: [],
  format: "",
  length: "",
  ageMin: "",
  ageMax: "",
  readingChallenge: "",
  readingLevel: "",
  customTags: "",
};

const splitTags = (text: string) =>
  text.split(",").filter((tag) => tag.trim() !== "");

function toInput(form: FormState) {
  return { ...form, customTags: splitTags(form.customTags) };
}

export function NewBookForm({
  existingCustomTags,
}: {
  existingCustomTags: string[];
}) {
  const inFlight = useRef(false);
  const router = useRouter();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [fieldError, setFieldError] = useState<FieldError | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<{
    id: string;
    title: string;
    author: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const set = <K extends keyof FormState>(field: K, value: FormState[K]) => {
    setForm((current) => ({ ...current, [field]: value }));
  };
  const toggle = (field: "genres" | "subjects" | "moods", value: string) => {
    setForm((current) => ({
      ...current,
      [field]: current[field].includes(value)
        ? current[field].filter((entry) => entry !== value)
        : [...current[field], value],
    }));
  };

  async function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    setSubmitError(null);
    setDuplicate(null);
    const input = toInput(form);
    // An early check only: the server's check is the one that counts (§8.2.5).
    const parsed = buildNewBookSchema({
      tags: TAG_LISTS,
      now: new Date(),
    }).safeParse(input);
    if (!parsed.success) {
      const { code, field } = newBookErrorOf(parsed.error);
      setFieldError({ field, message: newBookErrorMessage(code, field) });
      return;
    }
    setFieldError(null);
    inFlight.current = true;
    setSubmitting(true);
    try {
      const result = await addCatalogBook(input);
      if (result.ok) {
        if ("bookId" in result.data) {
          router.push(CATALOG_PATH); // step 7
          return;
        }
        setDuplicate(result.data.existing);
        inFlight.current = false;
        return;
      }
      inFlight.current = false;
      // 5a and 6a: every entry stays in the form.
      setSubmitError(
        result.error.errorId
          ? `${result.error.message} (Error ID: ${result.error.errorId})`
          : result.error.message,
      );
    } catch {
      inFlight.current = false;
      setSubmitError(
        "We couldn't save the book. Nothing was saved. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={(event) => {
        void onSubmit(event);
      }}
      noValidate
      className={styles.form}
    >
      <p className={styles.brand}>BookBuddies</p>
      <h1>Add a book</h1>
      <p className={styles.intro}>
        The book is saved as a draft. It is not recommended until it is
        published.
      </p>

      <BookFields
        form={form}
        existingCustomTags={existingCustomTags}
        fieldError={fieldError}
        set={set}
        toggle={toggle}
      />

      {duplicate && (
        <p role="alert">
          This book already exists: {duplicate.title} by {duplicate.author}.{" "}
          <Link href={`${CATALOG_PATH}/${duplicate.id}`}>Open it</Link>
        </p>
      )}

      {submitError ? (
        <p className={styles.error} role="alert">
          {submitError}
        </p>
      ) : null}

      <div className={styles.actions}>
        <button type="submit" disabled={submitting}>
          {submitting ? "Saving…" : "Save book"}
        </button>
        <Link href={CATALOG_PATH}>Cancel</Link>
      </div>
    </form>
  );
}
