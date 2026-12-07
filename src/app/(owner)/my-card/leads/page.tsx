import { redirect } from "next/navigation";
import { getOwnerPageSession } from "@/lib/auth/owner-session";
import { getProfileByCardId } from "@/lib/db/profiles";
import { listContactLeads } from "@/lib/db/contact-exchange";
import { LeadInbox } from "@/components/owner/lead-inbox";

export const dynamic = "force-dynamic";

export default async function LeadInboxPage() {
  const session = await getOwnerPageSession();
  if (!session) redirect("/");
  const [profile, initialData] = await Promise.all([
    getProfileByCardId(session.cardId),
    listContactLeads({ cardId: session.cardId }),
  ]);
  if (!profile) redirect("/");
  return <LeadInbox initialData={initialData} appearanceMode={profile.appearanceMode} />;
}
