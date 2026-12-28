import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { ToastProvider } from "@/components/ui/toast";
import { getEnv } from "@/lib/env";
import "@/styles/global.css";

export const metadata: Metadata = {
  title: { default: "WellTalk", template: "%s | WellTalk" },
  description: "English communication practice and feedback",
  robots: { index: false, follow: false },
};
// Lets the bottom bar keep clear of the phone's home indicator.
export const viewport: Viewport = { viewportFit: "cover" };

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  // Every page is made for one request, because its scripts carry that request's nonce (src/proxy.ts).
  await connection();
  return (
    <html lang="en">
      <body>
        {getEnv().SAMPLE_DATA === "yes" && (
          <p className="bg-indigo-soft px-16 py-4 text-center text-14 font-semibold text-ink">
            Sample data. Nobody here is a real person.
          </p>
        )}
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
