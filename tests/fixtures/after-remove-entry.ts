// A run-once test hook inside whichever transaction next deletes a shelf entry, right
// after the delete: the point where a removal has made its delete and not yet committed
// (design/shlf.md, UC-SHLF-kid-remove-book, the 1a race and 5a forced-abort rows). A
// test file registers it with
//
//   vi.mock("@/server/shelf/shelf-entries", async (importOriginal) =>
//     (await import("<path>/tests/fixtures/after-remove-entry")).withAfterRemoveEntry(
//       await importOriginal(),
//     ),
//   );
//
// then sets `afterRemoveEntry.run`. The hook is cleared before it runs, so it runs once.

type ShelfEntriesModule = typeof import("@/server/shelf/shelf-entries");

export const afterRemoveEntry: { run: null | (() => Promise<void>) } = {
  run: null,
};

/** The real module, with `removeShelfEntryInTx` followed by the hook. */
export function withAfterRemoveEntry(
  actual: ShelfEntriesModule,
): ShelfEntriesModule {
  return {
    ...actual,
    removeShelfEntryInTx: async (...args) => {
      const removed = await actual.removeShelfEntryInTx(...args);
      const run = afterRemoveEntry.run;
      afterRemoveEntry.run = null;
      if (run) await run();
      return removed;
    },
  };
}
