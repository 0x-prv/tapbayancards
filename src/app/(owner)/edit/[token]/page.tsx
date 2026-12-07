import Link from "next/link";

export default function OwnerEditUnavailablePage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-5 py-10">
      <div className="w-full max-w-md rounded-[28px] border border-border bg-surface p-7 text-center shadow-[var(--shadow-md)]">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-warning-surface text-xl font-extrabold text-warning">!</div>
        <h1 className="mt-5 text-2xl font-extrabold text-text-primary">Secure editing is coming next</h1>
        <p className="mt-3 text-sm leading-6 text-text-secondary">This token route stays unavailable until secure owner authorization is implemented in Phase 4.</p>
        <Link href="/my-card" className="mt-6 inline-flex min-h-12 items-center justify-center rounded-2xl bg-brand px-5 text-sm font-bold text-text-on-dark">Open demo workspace</Link>
      </div>
    </main>
  );
}
