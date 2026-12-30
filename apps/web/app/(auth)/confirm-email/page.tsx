import { Suspense } from "react";
import type { Metadata } from "next";
import { ConfirmEmail } from "./ConfirmEmail";

// The link itself is the key, so it mustn't be passed on to other sites or indexed.
export const metadata: Metadata = { title: "Confirm your email", referrer: "no-referrer", robots: { index: false } };

export default function ConfirmEmailPage() {
  return (
    <Suspense>
      <ConfirmEmail />
    </Suspense>
  );
}
