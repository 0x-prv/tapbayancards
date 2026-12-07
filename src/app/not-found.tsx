
import Link from "next/link";
import { ArrowLeft, CreditCard } from "lucide-react";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-5">
      <div className="w-full max-w-sm text-center">
        <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-3xl bg-brand-soft">
          <CreditCard className="h-10 w-10 text-brand" strokeWidth={1.8} />
        </div>

        <p className="mb-2 text-sm font-bold tracking-widest text-brand">
          ERROR 404
        </p>

        <h1 className="mb-3 text-3xl font-bold tracking-tight text-text-primary">
          Page Not Found
        </h1>

        <p className="mb-8 text-sm leading-6 text-text-secondary">
          The page you are looking for does not exist or may have
          been moved.
        </p>

        <Link href="/" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-brand px-6 font-semibold text-text-on-dark transition-colors hover:bg-brand-hover">
          <ArrowLeft size={18} />
          Back to Home
        </Link>

        <p className="mt-10 text-xs text-text-muted">
          Powered by Tapbayan Cards
        </p>
      </div>
    </main>
  );
}
