import { Suspense } from "react";
import { RecoveryForm } from "@/components/owner/recovery-form";

// Recovery URLs can carry a one-time token, so they are never indexed and the
// browser never sends them onward in a Referer header.
export const metadata = { title: "Recover card access", robots: { index: false, follow: false }, referrer: "no-referrer" as const };

export default function RecoverPage() {
  return <Suspense fallback={<main className="min-h-dvh bg-background" />}><RecoveryForm /></Suspense>;
}
