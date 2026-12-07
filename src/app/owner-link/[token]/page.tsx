import { redirect } from "next/navigation";

export const metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" as const };
export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function OwnerLinkPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  redirect(`/api/owner-link/${encodeURIComponent(token)}`);
}
