"use client";

import Image from "next/image";
import Link from "next/link";
import { useLive } from "@/app/_shelf/use-live";
import { avatarSrc } from "@/server/accounts-family/avatars";
import type { AwaitingFinish } from "@/server/shelf/finish";
import { loadAwaitingFinishes } from "./awaiting-actions";

async function readBooks(): Promise<AwaitingFinish[] | null> {
  const result = await loadAwaitingFinishes();
  if (result.ok) return result.data;
  if (result.error.code === "NOT_SIGNED_IN") {
    window.location.replace("/sign-in");
  }
  return null;
}

export function AwaitingFinishes({
  books: loaded,
}: {
  books: AwaitingFinish[];
}) {
  const books = useLive(loaded, readBooks);
  if (books.length === 0) return null;

  return (
    <section aria-labelledby="awaiting-finishes">
      <h2 id="awaiting-finishes">Books to confirm</h2>
      <ul>
        {books.map(({ childId, avatar, nickname, bookId, title }) => (
          <li key={JSON.stringify([childId, bookId])}>
            <Image src={avatarSrc(avatar)} alt="" width={32} height={32} />
            <Link
              href={`/parent/children/${childId}/shelf?finish=${encodeURIComponent(bookId)}`}
            >
              {nickname}: {title}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
