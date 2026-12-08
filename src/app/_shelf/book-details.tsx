import styles from "@/app/_components/popup.module.css";

/** A label and what to show under it. A row with nothing to show is left out. */
export type BookDetail = [label: string, value: string | undefined];

/** The facts about a book in a shelf's pop-up, in columns so they fit without scrolling. */
export function BookDetails({ details }: { details: BookDetail[] }) {
  return (
    <dl className={styles.details}>
      {details.map(
        ([label, value]) =>
          value && (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ),
      )}
    </dl>
  );
}
