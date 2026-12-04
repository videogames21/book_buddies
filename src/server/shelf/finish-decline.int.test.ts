import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it } from "vitest";
import { resetDatabase } from "../../../tests/integration/db";
import { getDb, withTransaction } from "@/server/lib/db";
import {
  createFinishDeclinedNoticeInTx,
  createRemovalNoticeInTx,
  findDeclineReceipt,
  peekUnseenChildNotices,
} from "@/server/notification/child-notices";

const CHILD = "child-decline-receipt";
const OTHER_CHILD = "child-decline-other";
const majority = { readConcern: { level: "majority" as const } };

beforeEach(resetDatabase);

describe("finish-declined notice and its receipt (UC-SHLF-par-finish-book 4b)", () => {
  it("writes the notice with the attempt ID and the book only in the receipt", async () => {
    const noticeId = new ObjectId();
    await withTransaction((tx) =>
      createFinishDeclinedNoticeInTx(tx, CHILD, "book-a", noticeId),
    );

    expect(
      await getDb().collection("childNotices").findOne({ _id: noticeId }),
    ).toEqual({
      _id: noticeId,
      childId: CHILD,
      kind: "finish-declined",
      declinedBookId: "book-a",
      createdAt: expect.any(Date) as Date,
    });
    expect(await peekUnseenChildNotices(CHILD)).toEqual([
      { id: noticeId.toHexString(), kind: "finish-declined" },
    ]);
    expect(await findDeclineReceipt(CHILD, noticeId, majority)).toEqual({
      declinedBookId: "book-a",
    });
  });

  it("reads a receipt only within the child and the kind", async () => {
    const declined = new ObjectId();
    await withTransaction(async (tx) => {
      await createFinishDeclinedNoticeInTx(tx, OTHER_CHILD, "book-a", declined);
      await createRemovalNoticeInTx(tx, CHILD, "book-b");
    });
    const removal = await getDb()
      .collection("childNotices")
      .findOne({ childId: CHILD, kind: "book-removed" });

    expect(await findDeclineReceipt(CHILD, declined, majority)).toBeNull();
    expect(
      await withTransaction((tx) =>
        findDeclineReceipt(CHILD, declined, { session: tx }),
      ),
    ).toBeNull();
    expect(
      await findDeclineReceipt(CHILD, removal?._id as ObjectId, majority),
    ).toBeNull();
  });

  it("refuses a second notice with the same attempt ID", async () => {
    const noticeId = new ObjectId();
    await withTransaction((tx) =>
      createFinishDeclinedNoticeInTx(tx, CHILD, "book-a", noticeId),
    );

    await expect(
      withTransaction((tx) =>
        createFinishDeclinedNoticeInTx(tx, CHILD, "book-b", noticeId),
      ),
    ).rejects.toMatchObject({ code: 11000 });
    expect(await findDeclineReceipt(CHILD, noticeId, majority)).toEqual({
      declinedBookId: "book-a",
    });
  });
});
