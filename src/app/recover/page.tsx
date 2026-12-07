import Link from "next/link";

export default async function RecoverPage({ searchParams }: { searchParams: Promise<{ google?: string }> }) {
  const { google } = await searchParams;
  const message = google === "recovery_failed"
    ? "Google recovery could not be completed. Check that you use the account linked to your card, then try again."
    : undefined;
  return <main className="flex min-h-dvh items-center justify-center bg-background px-5 text-text-primary"><section className="w-full max-w-md rounded-3xl border border-border bg-surface p-8 shadow-sm"><h1 className="text-2xl font-extrabold">Recover card access</h1><p className="mt-3 text-sm leading-6 text-text-secondary">Continue with the verified Google account previously linked to your Tapbayan card.</p>{message ? <p role="alert" className="mt-5 rounded-2xl bg-danger-surface p-4 text-sm leading-6 text-danger">{message}</p> : null}<a href="/api/auth/google/start?purpose=recover" className="mt-6 flex min-h-12 items-center justify-center rounded-xl bg-brand px-4 text-sm font-bold text-text-on-dark">Continue with Google</a><p className="mt-5 text-center text-xs text-text-secondary">Only a Google account explicitly linked to a card can recover its owner session.</p><Link href="/" className="mt-5 block text-center text-sm font-semibold text-brand">Return home</Link></section></main>;
}
