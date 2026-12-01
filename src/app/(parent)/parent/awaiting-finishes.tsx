import Image from "next/image";
import Link from "next/link";
import { avatarSrc } from "@/server/accounts-family/avatars";
import type { AwaitingFinish } from "@/server/shelf/finish";

export function AwaitingFinishes({ books }: { books: AwaitingFinish[] }) {
  if (books.length === 0) return null;

  return (
    <section aria-labelledby="awaiting-finishes">
      <h2 id="awaiting-finishes">Books to confirm</h2>
      <ul>
        {books.map(({ childId, avatar, nickname, bookId, title }) => (
          <li key={JSON.stringify([childId, bookId])}>
            <Image src={avatarSrc(avatar)} alt="" width={32} height={32} />
            <Link
              href={`/parent/children/${childId}/shelf/${encodeURIComponent(bookId)}/finish`}
            >
              {nickname}: {title}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
