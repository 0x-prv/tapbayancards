import { notFound } from "next/navigation";
import { getCardByActivationSecret } from "@/lib/db/cards";
import { ActivationForm } from "@/components/owner/activation-form";
import { TapbayanLogo } from "@/components/brand/tapbayan-logo";
import { redirect } from "next/navigation";

export const metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" as const };

export default async function NfcActivationPage({ params }: { params: Promise<{ cardId: string; secret: string }> }) {
  const { cardId, secret } = await params;
  const card = await getCardByActivationSecret(cardId, secret);
  if (!card || card.status === "revoked") notFound();
  if (card.status === "active" && card.publicSlug) redirect(`/card/${encodeURIComponent(card.publicSlug)}`);
  return <main className="min-h-screen bg-background px-5 py-10 text-text-primary"><div className="mx-auto max-w-2xl text-center"><TapbayanLogo className="mx-auto h-11 w-[58px]" appearance="light" alt="Tapbayan Cards" priority /><p className="mt-5 text-xs font-bold uppercase tracking-[.16em] text-brand">Tapbayan Cards</p><h1 className="mt-3 text-3xl font-extrabold tracking-[-.7px]">Set up your digital card</h1><p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-text-secondary">Complete your profile once. Your physical NFC card will continue opening the public profile after activation.</p><div className="mt-8"><ActivationForm cardId={card.id} secret={secret} industry={card.industry} /></div></div></main>;
}
