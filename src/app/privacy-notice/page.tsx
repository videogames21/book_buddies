import { Shell } from "@/app/_components/shell";

// In the public shell (§8.2.12). It opens in a new tab, so it has no back link.
export default function PrivacyNoticePendingPage() {
  return (
    <Shell audience="public">
      <main>
        <h1>Privacy notice pending</h1>
        <p>
          This development preview uses invented test data. The client must
          supply BookBuddies’ privacy notice before this feature is released.
        </p>
        <p>
          The notice opens in a new tab so nothing you chose is lost. Close this
          tab to go back to where you were.
        </p>
      </main>
    </Shell>
  );
}
