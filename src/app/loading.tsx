
export default function Loading() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background" role="status" aria-label="Loading Tapbayan Cards">
      <div className="flex flex-col items-center gap-4">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-brand-soft border-t-brand" aria-hidden="true" />

        <p className="text-sm font-medium text-text-secondary">
          Loading Tapbayan Cards...
        </p>
      </div>
    </main>
  );
}
