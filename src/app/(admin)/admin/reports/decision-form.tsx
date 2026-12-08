"use client";

import { useActionState } from "react";
import Link from "next/link";
import { ActionRow } from "@/app/_components/action-row";
import { buttonClass } from "@/app/_components/buttons";
import { BLOCK_REASONS } from "@/shared/catalog/block-reasons";
import { CATALOG_PATH } from "../catalog/paths";
import { saveBookDecision } from "./actions";

export function DecisionForm({
  bookId,
  entry,
  kind,
  reportId,
}: {
  bookId: string;
  entry: "catalog" | "reports";
  kind: "block" | "close" | "discard" | "warn";
  reportId?: string;
}) {
  const [result, action, pending] = useActionState(
    saveBookDecision.bind(null, bookId),
    null,
  );
  const label = {
    block: "Block book",
    warn: "Warn parent",
    close: "Close as blocked",
    discard: "Discard reports",
  }[kind];
  return (
    <form action={action}>
      <h2>{label}</h2>
      <input type="hidden" name="entry" value={entry} />
      <input type="hidden" name="kind" value={kind} />
      {reportId && <input type="hidden" name="reportId" value={reportId} />}
      {kind === "block" && (
        <label>
          Reason{" "}
          <select name="reason" defaultValue="" required>
            <option value="">Choose a reason</option>
            {BLOCK_REASONS.map((reason) => (
              <option key={reason}>{reason}</option>
            ))}
          </select>
        </label>
      )}
      <p>
        <label>
          <input type="checkbox" name="confirmed" value="yes" required />{" "}
          Confirm this decision
        </label>
      </p>
      {result && !result.ok && <p role="alert">{result.error.message}</p>}
      <ActionRow
        secondary={
          <Link
            className={buttonClass("secondary")}
            href={entry === "catalog" ? CATALOG_PATH : "/admin/reports"}
          >
            Cancel
          </Link>
        }
        main={
          <button
            className={buttonClass(kind === "block" ? "danger" : "primary")}
            disabled={pending}
          >
            {label}
          </button>
        }
      />
    </form>
  );
}
