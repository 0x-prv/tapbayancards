import { redirect } from "next/navigation";

// Older admin recovery links used /edit/{token}. They now open the recovery
// page, which only claims ownership after the owner presses Claim Ownership.
export const metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" as const };

export default async function LegacyOwnerRecoveryPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  redirect(`/recover?token=${encodeURIComponent(token)}`);
}
