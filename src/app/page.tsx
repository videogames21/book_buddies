import { redirect } from "next/navigation";

// The shared sign-in page is the home screen (§8.2.12), and it opens on Grown-up sign-in.
export default function HomePage() {
  redirect("/sign-in");
}
