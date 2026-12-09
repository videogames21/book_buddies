"use client";

import {
  ageWarning,
  type NewBookField,
} from "@/shared/catalog/new-book-schema";
import {
  FORMATS,
  GENRES,
  LENGTHS,
  MOODS,
  READING_CHALLENGES,
  SUBJECTS,
} from "@/shared/catalog/tags";
import styles from "./new-book.module.css";

export type FormState = {
  title: string;
  author: string;
  year: string;
  isbn: string;
  noIsbn: boolean;
  genres: string[];
  subjects: string[];
  moods: string[];
  format: string;
  length: string;
  ageMin: string;
  ageMax: string;
  readingChallenge: string;
  readingLevel: string;
  customTags: string;
};

export type FieldError = { field: NewBookField; message: string };

export function BookFields({
  form,
  existingCustomTags,
  fieldError,
  set,
  toggle,
}: {
  form: FormState;
  existingCustomTags: string[];
  fieldError: FieldError | null;
  set: <K extends keyof FormState>(field: K, value: FormState[K]) => void;
  toggle: (field: "genres" | "subjects" | "moods", value: string) => void;
}) {
  const errorFor = (field: NewBookField) =>
    fieldError?.field === field ? (
      <p id={`${field}-error`} className={styles.error}>
        {fieldError.message}
      </p>
    ) : null;
  const invalid = (field: NewBookField) =>
    fieldError?.field === field
      ? { "aria-invalid": true, "aria-describedby": `${field}-error` }
      : {};

  const min = form.ageMin.trim() === "" ? NaN : Number(form.ageMin);
  const max = form.ageMax.trim() === "" ? NaN : Number(form.ageMax);
  const warning =
    Number.isInteger(min) && Number.isInteger(max)
      ? ageWarning(min, max)
      : null; // 4i: a warning, never an error

  const checks = (
    field: "genres" | "subjects" | "moods",
    values: readonly string[],
  ) => (
    <div className={styles.checks}>
      {values.map((value) => (
        <label key={value}>
          <input
            type="checkbox"
            checked={form[field].includes(value)}
            onChange={() => {
              toggle(field, value);
            }}
          />
          {value}
        </label>
      ))}
    </div>
  );
  const select = (
    field: "format" | "length" | "readingChallenge",
    label: string,
    values: readonly string[],
  ) => (
    <>
      <label>
        {label}
        <select
          value={form[field]}
          onChange={(e) => {
            set(field, e.target.value);
          }}
          {...invalid(field)}
        >
          <option value="">Choose one</option>
          {values.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </label>
      {errorFor(field)}
    </>
  );
  const text = (field: keyof FormState & NewBookField, label: string) => (
    <>
      <label>
        {label}
        <input
          value={form[field]}
          onChange={(e) => {
            set(field, e.target.value);
          }}
          autoComplete="off"
          {...invalid(field)}
        />
      </label>
      {errorFor(field)}
    </>
  );

  return (
    <>
      {text("title", "Title")}
      {text("author", "Author")}
      {text("year", "Year published")}

      <label>
        ISBN
        <input
          value={form.isbn}
          onChange={(e) => {
            set("isbn", e.target.value);
          }}
          autoComplete="off"
          {...invalid("isbn")}
        />
      </label>
      <label className={styles.inline}>
        <input
          type="checkbox"
          checked={form.noIsbn}
          onChange={(e) => {
            set("noIsbn", e.target.checked);
          }}
        />
        This book has no ISBN
      </label>
      {errorFor("isbn")}

      <fieldset>
        <legend>Genre</legend>
        {checks("genres", GENRES)}
        {errorFor("genres")}
      </fieldset>

      <fieldset>
        <legend>Subjects (optional)</legend>
        {checks("subjects", SUBJECTS)}
        {errorFor("subjects")}
      </fieldset>

      <fieldset>
        <legend>Mood</legend>
        {checks("moods", MOODS)}
        {errorFor("moods")}
      </fieldset>

      {select("format", "Format", FORMATS)}
      {select("length", "Length", LENGTHS)}
      {text("ageMin", "Suggested age min")}
      {text("ageMax", "Suggested age max")}
      {warning ? (
        <p className={styles.warning} role="status">
          {warning}
        </p>
      ) : null}
      {select("readingChallenge", "Reading challenge", READING_CHALLENGES)}
      {text("readingLevel", "Reading level (optional)")}
      {text("customTags", "Custom tags (optional, separated by commas)")}
      {existingCustomTags.length > 0 ? (
        <p className={styles.hint}>
          Existing custom tags: {existingCustomTags.join(", ")}
        </p>
      ) : null}
    </>
  );
}
