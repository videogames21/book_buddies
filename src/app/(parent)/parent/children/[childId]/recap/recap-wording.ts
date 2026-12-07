import { CATEGORY_LABELS, RATING_LABELS } from "@/app/_shelf/categories";
import type { RecapCounts, RecapPeriod } from "@/server/accounts-family/recap";
import type { HistoryLine } from "@/server/shelf/shelf-history";

// The recap's words (UC-PAR-view-growth-report; design/par.md, Parent Dashboard screens).
// The data carries no wording, so the page chooses it here.

export const PERIOD_NAMES: Record<RecapPeriod, string> = {
  week: "past week",
  month: "past month",
};

/** A count said in words, so a zero is said, not hidden. */
export function booksPhrase(count: number): string {
  if (count === 0) return "no books";
  if (count === 1) return "1 book";
  return `${String(count)} books`;
}

export function summarySentence(
  nickname: string,
  period: RecapPeriod,
  { finished, rated, shelved }: RecapCounts,
): string {
  return `In the ${PERIOD_NAMES[period]}, ${nickname} finished ${booksPhrase(finished)}, rated ${booksPhrase(rated)} and added or moved ${booksPhrase(shelved)} on the shelf.`;
}

/** 3a: the period kept no shelf history line and no batch. */
export function emptyMessage(nickname: string, period: RecapPeriod): string {
  return `Nothing new for ${nickname} in the ${PERIOD_NAMES[period]}. Their activity will show here.`;
}

/** One template per line kind. A finish does not say which parent confirmed it. */
export function lineWording(line: HistoryLine, nickname: string): string {
  switch (line.kind) {
    case "shelved":
      return `${line.title} is in ${CATEGORY_LABELS[line.category]}`;
    case "finished":
      return `Finish confirmed: ${line.title}`;
    case "rated":
      return `${nickname} rated ${line.title}: ${RATING_LABELS[line.rating]}`;
  }
}
