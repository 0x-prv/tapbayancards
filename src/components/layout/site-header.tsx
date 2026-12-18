import { ArrowLeft, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { TapbayanLogo } from "@/components/brand/tapbayan-logo";

type SiteHeaderProps = {
  inverse?: boolean;
  isOwner?: boolean;
  backHref?: string;
  backLabel?: string;
  showHomeNavigation?: boolean;
};

export function SiteHeader({ inverse = false, isOwner = false, backHref, backLabel = "Back to home", showHomeNavigation = false }: SiteHeaderProps) {
  const muted = inverse ? "text-white/70 hover:text-white" : "text-text-secondary hover:text-text-primary";
  const control = inverse
    ? "border-white/20 bg-white/10 text-white hover:border-gold hover:bg-white/15"
    : "border-border-strong bg-surface text-text-primary hover:border-gold hover:bg-gold-soft";

  return (
    <header className={`relative z-20 border-b ${inverse ? "border-white/15" : "border-border bg-background/95 backdrop-blur-sm"}`}>
      <div className="content-shell flex min-h-16 items-center justify-between gap-3 py-3 sm:min-h-20">
        {backHref ? (
          <Link href={backHref} aria-label={backLabel} className={`btn min-h-11 w-11 rounded-full border p-0 ${control}`}>
            <ArrowLeft aria-hidden="true" size={18} />
          </Link>
        ) : (
          <BrandLockup inverse={inverse} />
        )}

        {backHref ? <BrandLockup inverse={inverse} compact /> : null}

        {showHomeNavigation ? (
          <nav className={`hidden items-center gap-7 text-sm font-semibold md:flex ${muted}`} aria-label="Primary navigation">
            <a href="#experience">Experience</a>
            <a href="#how-it-works">How it works</a>
            <a href="#customize">Customize</a>
          </nav>
        ) : null}

        <div className="flex items-center gap-2">
          {isOwner ? <Link href="/my-card" className={`btn min-h-11 px-3 text-sm sm:px-4 ${control}`}><span className="hidden sm:inline">Edit My Profile</span><span className="sm:hidden">Manage</span><ArrowUpRight aria-hidden="true" size={14} /></Link> : null}
          {!backHref && !isOwner ? <Link href="/card/demo" className="btn btn-secondary min-h-11 px-3 text-sm sm:px-4"><span className="sm:hidden">Demo</span><span className="hidden sm:inline">See live card</span><ArrowUpRight aria-hidden="true" size={15} /></Link> : null}
        </div>
      </div>
      {showHomeNavigation ? <nav className="border-t border-border md:hidden" aria-label="Mobile primary navigation"><div className="content-shell scroll-fade-x flex gap-5 overflow-x-auto py-2.5 text-xs font-bold text-text-secondary"><a className="hit-area flex min-h-8 shrink-0 items-center" href="#experience">Experience</a><a className="hit-area flex min-h-8 shrink-0 items-center" href="#how-it-works">How it works</a><a className="hit-area flex min-h-8 shrink-0 items-center" href="#customize">Customize</a></div></nav> : null}
    </header>
  );
}

export function BrandLockup({ inverse = false, compact = false }: { inverse?: boolean; compact?: boolean }) {
  return (
    <Link href="/" className={`flex min-h-11 shrink-0 items-center gap-2.5 ${inverse ? "text-white" : "text-text-primary"}`} aria-label="Tapbayan Cards home">
      <TapbayanLogo className={compact ? "h-10 w-[53px]" : "h-11 w-[58px]"} appearance={inverse ? "dark" : "light"} alt="Tapbayan Cards" priority />
    </Link>
  );
}
