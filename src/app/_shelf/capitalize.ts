const MINOR_WORDS = new Set(["and", "but", "of", "or", "the", "to", "with"]);

/**
 * Catalog tags are stored in lower case (src/shared/catalog/tags.ts). For display, each
 * word gets a capital, including after a hyphen or slash; a short joining word does not.
 * Letters that are already capitals stay as they are.
 */
export function capitalize(text: string): string {
  return text.replace(/[\p{L}\p{N}’']+/gu, (word, at: number) =>
    at > 0 && MINOR_WORDS.has(word)
      ? word
      : word.charAt(0).toUpperCase() + word.slice(1),
  );
}

/** Several tags on one line. */
export const capitalizeList = (tags: string[]): string =>
  tags.map(capitalize).join(", ");
