import type {
  RatingValue,
  ShelfCategory,
} from "@/server/shelf/shelf-collections";

export const CATEGORY_LABELS: Record<ShelfCategory, string> = {
  readingNow: "Reading Now",
  wantToRead: "Want to Read",
  maybeLater: "Maybe Later",
  finished: "Finished",
};

// Words, never a number (BR-kid-no-metrics).
export const RATING_LABELS: Record<RatingValue, string> = {
  lovedIt: "Loved it",
  likedIt: "Liked it",
  okay: "It was okay",
  notForMe: "Not for me",
};
