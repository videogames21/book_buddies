import Link from "next/link";

export type NoticeItem = { id: string; createdAt: Date; text: string };

export type NoticeListProps = { notices: NoticeItem[] };

/** The parent's notifications, newest first, each with its date and text. */
export function NoticeList({ notices }: NoticeListProps) {
  return (
    <main>
      <p>
        <Link href="/parent">Back</Link>
      </p>
      <h1>Notifications</h1>
      {notices.length ? (
        <ul>
          {notices.map(({ id, createdAt, text }) => (
            <li key={id}>
              <time dateTime={createdAt.toISOString()}>
                {createdAt.toISOString().slice(0, 10)}
              </time>
              <p>{text}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p>You have no notifications.</p>
      )}
    </main>
  );
}
