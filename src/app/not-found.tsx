import Link from "next/link";

export default function NotFound() {
  return (
    <main>
      <h1>Page not found</h1>
      <p>The address may be wrong, or you may not have access.</p>
      <Link href="/">Go to the start page</Link>
    </main>
  );
}
