"use client";

import Link from "next/link";
import { useRef, useState, type SubmitEvent } from "react";
import { ActionRow } from "@/app/_components/action-row";
import { buttonClass } from "@/app/_components/buttons";
import { Popup } from "@/app/_components/popup";
import type {
  AdminBookRow,
  CatalogEditIntent,
  CatalogEditOutcome,
} from "@/server/catalog/books";
import {
  buildEditableBookSchema,
  newBookErrorMessage,
  newBookErrorOf,
} from "@/shared/catalog/new-book-schema";
import { TAG_LISTS } from "@/shared/catalog/tags";
import {
  BookFields,
  type FieldError,
  type FormState,
} from "../new/book-fields";
import styles from "../new/new-book.module.css";
import { editCatalogBook } from "./actions";

const catalog = "/admin/catalog";
const statusLabel = { draft: "Draft", active: "Active", blocked: "Blocked" };

function fill(book: AdminBookRow): FormState {
  return {
    title: book.title,
    author: book.author,
    year: String(book.year),
    isbn: book.isbn ?? "",
    noIsbn: book.isbn === undefined,
    genres: book.genres ?? [],
    subjects: book.subjects ?? [],
    moods: book.moods ?? [],
    format: book.format ?? "",
    length: book.length ?? "",
    ageMin: book.ageMin === undefined ? "" : String(book.ageMin),
    ageMax: book.ageMax === undefined ? "" : String(book.ageMax),
    readingChallenge: book.readingChallenge ?? "",
    readingLevel: book.readingLevel ?? "",
    customTags: book.customTags?.join(", ") ?? "",
  };
}

const comparison: readonly [keyof Omit<FormState, "noIsbn">, string][] = [
  ["title", "Title"],
  ["author", "Author"],
  ["year", "Year"],
  ["isbn", "ISBN"],
  ["genres", "Genres"],
  ["subjects", "Subjects"],
  ["moods", "Moods"],
  ["format", "Format"],
  ["length", "Length"],
  ["ageMin", "Minimum age"],
  ["ageMax", "Maximum age"],
  ["readingChallenge", "Reading challenge"],
  ["readingLevel", "Reading level"],
  ["customTags", "Custom tags"],
];

function format(value: string | string[]) {
  return (Array.isArray(value) ? value.join(", ") : value) || "Not set";
}

export function CatalogEditor({
  initial,
  existingCustomTags,
}: {
  initial: AdminBookRow;
  existingCustomTags: string[];
}) {
  const [book, setBook] = useState(initial);
  const [form, setForm] = useState(() => fill(initial));
  const [fieldError, setFieldError] = useState<FieldError | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState<CatalogEditIntent | null>(null);
  const [outcome, setOutcome] = useState<Exclude<
    CatalogEditOutcome,
    { kind: "saved" }
  > | null>(null);
  const [reloadRequired, setReloadRequired] = useState(false);
  const inFlight = useRef(false);
  const notice = useRef<HTMLDivElement>(null);
  const save = useRef<HTMLButtonElement>(null);

  function focusNotice() {
    requestAnimationFrame(() => notice.current?.focus());
  }

  function change<K extends keyof FormState>(field: K, value: FormState[K]) {
    setForm((previous) => ({ ...previous, [field]: value }));
    setFieldError(null);
    setStatus("");
    if (outcome?.kind !== "stale") setOutcome(null);
  }

  function toggle(field: "genres" | "subjects" | "moods", value: string) {
    change(
      field,
      form[field].includes(value)
        ? form[field].filter((entry) => entry !== value)
        : [...form[field], value],
    );
  }

  async function submit(intent: CatalogEditIntent) {
    if (inFlight.current || outcome?.kind === "stale" || reloadRequired) return;
    setError("");
    setStatus("");
    setOutcome(null);
    const fields = {
      ...form,
      customTags: form.customTags.split(",").filter((tag) => tag.trim() !== ""),
    };
    const validation = buildEditableBookSchema({
      tags: TAG_LISTS,
      now: new Date(),
    }).safeParse(fields);
    if (!validation.success) {
      const { code, field } = newBookErrorOf(validation.error);
      setFieldError({ field, message: newBookErrorMessage(code, field) });
      requestAnimationFrame(() => {
        const target = document.querySelector<HTMLElement>(
          '[aria-invalid="true"]',
        );
        if (target) target.focus();
        else notice.current?.focus();
      });
      return;
    }
    setFieldError(null);
    inFlight.current = true;
    setPending(intent);
    try {
      const result = await editCatalogBook({
        id: book.id,
        revision: book.catalogRevision ?? 0,
        intent,
        fields,
      });
      if (!result.ok) {
        const { code, message, errorId } = result.error;
        setError(errorId ? `${message} (Error ID: ${errorId})` : message);
        if (code === "SAVE_OUTCOME_UNKNOWN") setReloadRequired(true);
        focusNotice();
      } else if (result.data.kind === "saved") {
        setBook(result.data.book);
        setForm(fill(result.data.book));
        setStatus(intent === "publish" ? "Book published." : "Book saved.");
      } else {
        setOutcome(result.data);
        if (result.data.kind !== "confirm-draft") focusNotice();
      }
    } catch {
      setError(
        "We couldn't confirm the save. Reload and check the book before trying again.",
      );
      setReloadRequired(true);
      focusNotice();
    } finally {
      inFlight.current = false;
      setPending(null);
    }
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    void submit("save");
  }

  function closeWarning() {
    setOutcome(null);
    requestAnimationFrame(() => save.current?.focus());
  }

  const stale = outcome?.kind === "stale" ? outcome.current : null;
  const currentFields = stale ? fill(stale) : null;
  const disabled = pending !== null || stale !== null || reloadRequired;

  return (
    <>
      <h1>Edit a catalog book</h1>
      <p>
        Status: <strong>{statusLabel[book.status]}</strong>
      </p>
      <div ref={notice} tabIndex={-1}>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        {reloadRequired && (
          <button
            type="button"
            className={buttonClass("secondary")}
            onClick={() => {
              window.location.reload();
            }}
          >
            Reload book
          </button>
        )}
        {status && <p role="status">{status}</p>}
        {pending && (
          <p role="status">
            {pending === "confirm-draft"
              ? "Returning to draft…"
              : pending === "publish"
                ? "Publishing…"
                : "Saving…"}
          </p>
        )}
        {outcome?.kind === "duplicate" && (
          <p role="alert">
            This book already exists: {outcome.existing.title} by{" "}
            {outcome.existing.author}.{" "}
            <Link href={`${catalog}/${outcome.existing.id}`}>Open it</Link>
          </p>
        )}
        {stale && currentFields && (
          <section aria-label="This book changed">
            <h2>This book changed</h2>
            <p>
              Current status: {statusLabel[stale.status]}. Review the newer
              values before saving your changes.
            </p>
            <dl>
              {comparison
                .filter(
                  ([key]) => format(currentFields[key]) !== format(form[key]),
                )
                .map(([key, label]) => (
                  <div key={key}>
                    <dt>{label}</dt>
                    <dd>Current: {format(currentFields[key])}</dd>
                    <dd>Your attempt: {format(form[key])}</dd>
                  </div>
                ))}
            </dl>
            <button
              type="button"
              className={buttonClass("secondary")}
              onClick={() => {
                setBook(stale);
                setOutcome(null);
                requestAnimationFrame(() => save.current?.focus());
              }}
            >
              Continue editing
            </button>
          </section>
        )}
      </div>
      <form className={styles.form} noValidate onSubmit={handleSubmit}>
        <fieldset disabled={disabled}>
          <legend>Book details</legend>
          <BookFields
            form={form}
            existingCustomTags={existingCustomTags}
            fieldError={fieldError}
            set={change}
            toggle={toggle}
          />
        </fieldset>
        <ActionRow
          secondary={
            <Link href={catalog} className={buttonClass("secondary")}>
              Cancel
            </Link>
          }
          main={
            <div className={styles.checks}>
              <button
                ref={save}
                type="submit"
                disabled={disabled}
                className={buttonClass(
                  book.status === "draft" ? "secondary" : "primary",
                )}
              >
                Save
              </button>
              {book.status === "draft" && (
                <button
                  type="button"
                  disabled={disabled}
                  className={buttonClass("primary")}
                  onClick={() => {
                    void submit("publish");
                  }}
                >
                  Publish
                </button>
              )}
            </div>
          }
        />
      </form>
      {outcome?.kind === "confirm-draft" && (
        <Popup label="Return to draft?" onClose={closeWarning}>
          <h2>Return to draft?</h2>
          <p>
            This book will stop appearing in recommendations and search until it
            is published again.
          </p>
          <ul>
            {outcome.missingTags.map((tag) => (
              <li key={tag}>{newBookErrorMessage("TAG_REQUIRED", tag)}</li>
            ))}
          </ul>
          <ActionRow
            secondary={
              <button
                type="button"
                className={buttonClass("secondary")}
                onClick={closeWarning}
              >
                Cancel
              </button>
            }
            main={
              <button
                type="button"
                className={buttonClass("primary")}
                onClick={() => {
                  void submit("confirm-draft");
                }}
              >
                Return to draft
              </button>
            }
          />
        </Popup>
      )}
    </>
  );
}
