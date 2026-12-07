import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { TapbayanLogo } from "@/components/brand/tapbayan-logo";
export function LegalPage({ title, intro, effectiveDate, sections }: any) {
    return <main className="min-h-dvh bg-background px-4 py-8 text-text-primary sm:px-6 sm:py-12">
      <article className="mx-auto max-w-3xl border border-border bg-surface px-6 py-8 shadow-[var(--shadow-sm)] sm:px-10 sm:py-12">
        <Link href="/" className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-brand underline-offset-4 hover:underline">
          <ArrowLeft aria-hidden="true" size={16} />
          <TapbayanLogo className="h-11 w-[58px]" alt="Tapbayan Cards" appearance="light" />
        </Link>
        <h1 className="page-title mt-7">{title}</h1>
        <p className="body-text mt-4 max-w-2xl text-text-secondary">{intro}</p>
        <p className="caption-text mt-3 text-text-muted">
          Effective {effectiveDate}
        </p>
        <div className="mt-10 space-y-8">
          {sections.map((section: any) => <section key={section.heading}>
            <h2 className="section-title">{section.heading}</h2>
            <div className="body-text mt-2 space-y-3 text-text-secondary">{section.children}</div>
          </section>)}
        </div>
        <footer className="caption-text mt-12 border-t border-border pt-5 text-text-muted">Questions about this document? Contact Tapbayan at 
          <a className="underline underline-offset-4" href="mailto:princeroveev@gmail.com">
            princeroveev@gmail.com
          </a>
          .
        </footer>
      </article>
    </main>;
}
