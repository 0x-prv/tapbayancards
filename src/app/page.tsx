import Link from "next/link";
import { ArrowRight, ArrowUpRight, Check, Smartphone, Wifi } from "lucide-react";
import { BrandLockup, SiteHeader } from "@/components/layout/site-header";
export const metadata = {
    title: "Your introduction, one tap away",
    description: "Tapbayan Cards connects a physical NFC card to a digital profile with contact details, social links, portfolio work, and a custom call to action."
};
const capabilities = [
    {
        title: "Profile essentials",
        description: "The details people need to recognize and reach you.",
        items: [
            "Name, title, and business",
            "Bio, phone, and email"
        ]
    },
    {
        title: "Contact paths",
        description: "Give a new connection more than one useful next step.",
        items: [
            "Social links",
            "Custom call-to-action link"
        ]
    },
    {
        title: "Proof of work",
        description: "Bring the work behind your introduction into the profile.",
        items: [
            "Profile photo",
            "Portfolio image uploads"
        ]
    },
    {
        title: "Industry direction",
        description: "Start from a supported visual direction for your field.",
        items: [
            "Selectable industry themes",
            "Theme fallback when imagery is unavailable"
        ]
    }
];
const steps = [
    {
        name: "Tap",
        text: "Hold the NFC card near a compatible phone. Its assigned Tapbayan profile opens in the browser."
    },
    {
        name: "View",
        text: "See the profile details the owner has chosen to share—without asking for an app download."
    },
    {
        name: "Connect",
        text: "Save contact details, follow a social link, view the portfolio, or use the profile call to action."
    }
];
function NfcExperience() {
    return <div className="relative" role="img" aria-labelledby="experience-visual-title">
      <p id="experience-visual-title" className="sr-only">
        Illustrative product view showing a Tapbayan NFC card opening a digital profile with contact details, social links, portfolio work, and a custom call to action.
      </p>
      <div className="grid items-center gap-5 md:grid-cols-[minmax(0,0.9fr)_40px_minmax(0,1fr)] md:gap-3">
        <div
          className="relative aspect-[1.586/1] overflow-hidden rounded-tap-xl border border-white/15 bg-surface-inverse p-5 text-text-on-dark shadow-[var(--shadow-md)] sm:p-7"
        >
          <div
            className="pointer-events-none absolute inset-4 rounded-[12px] border border-white/10 sm:inset-5 sm:rounded-[8px]"
          />
          <div className="relative flex h-full flex-col justify-between">
            <div className="flex items-start justify-between gap-4">
              <span className="text-sm font-bold tracking-[-0.02em] sm:text-base">Tapbayan Cards</span>
              <Wifi aria-hidden="true" className="rotate-90 text-gold" size={23} strokeWidth={1.8} />
            </div>
            <div>
              <p className="font-mono text-[0.65rem] uppercase tracking-[0.16em] text-white/60">
                NFC business card
              </p>
              <p className="mt-2 text-xl font-bold tracking-[-0.03em] sm:text-2xl">
                Tap to introduce yourself.
              </p>
            </div>
          </div>
        </div>
        <div className="flex justify-center text-brand">
          <ArrowRight aria-hidden="true" className="rotate-90 md:rotate-0" size={28} strokeWidth={1.5} />
        </div>
        <div className="rounded-tap-xl border border-border bg-surface p-5 shadow-[var(--shadow-sm)] sm:p-6">
          <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
            <div>
              <p className="font-mono text-[0.65rem] uppercase tracking-[0.16em] text-text-muted">
                Digital profile
              </p>
              <p className="mt-2 text-lg font-bold tracking-[-0.02em]">Your profile, ready to connect.</p>
            </div>
            <Smartphone aria-hidden="true" className="shrink-0 text-brand" size={21} strokeWidth={1.8} />
          </div>
          <ul className="mt-1 divide-y divide-border" aria-label="Supported profile areas">
            {[
                                    "Contact details",
                                    "Social links",
                                    "Portfolio",
                                    "Custom call to action"
                                ].map((item) => <li
              className="flex min-h-12 items-center gap-3 py-3 text-sm font-semibold text-text-secondary"
              key={item}
            >
              <Check aria-hidden="true" className="shrink-0 text-success" size={17} strokeWidth={2.2} />
              {item}
            </li>)}
          </ul>
        </div>
      </div>
      <p className="caption-text mt-4 text-center text-text-muted">
        Illustrative interface—the profile content belongs to the card owner.
      </p>
    </div>;
}
export default function HomePage() {
    return <main className="min-h-dvh overflow-x-hidden bg-background text-text-primary">
      <a
        href="#experience"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-tap-md focus:bg-surface focus:px-4 focus:py-3 focus:text-sm focus:font-bold focus:text-brand focus:shadow-[var(--shadow-md)]"
      >
        Skip to main content
      </a>
      <div className="sticky top-0 z-40"><SiteHeader showHomeNavigation /></div>
      <section
        id="experience"
        className="home-hero content-shell scroll-mt-32 pt-14 pb-20 sm:pt-20 sm:pb-24 lg:pt-28 lg:pb-32"
      >
        <div
          className="grid items-center gap-14 lg:grid-cols-[minmax(0,0.88fr)_minmax(500px,1.12fr)] lg:gap-20"
        >
          <div>
            <h1 className="display-title max-w-[12ch] text-text-primary">
              Turn a tap into
              <span className="block text-brand">a better introduction.</span>
            </h1>
            <p className="body-text mt-6 max-w-[36rem] text-text-secondary">
              Tapbayan Cards connects a physical NFC card to a digital profile that can carry your contact details, social links, portfolio, and next step—all in one place.
            </p>
            <div className="mt-8 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
              <Link href="/card/demo" className="btn btn-primary btn-full sm:w-auto">
                See the live card
                <ArrowUpRight aria-hidden="true" size={17} />
              </Link>
              <a href="#how-it-works" className="btn btn-outline btn-full sm:w-auto">
                How it works
                <ArrowRight aria-hidden="true" size={16} />
              </a>
            </div>
            <div className="mt-7 flex flex-wrap gap-x-6 gap-y-3 text-sm font-semibold text-text-secondary">
              <span className="inline-flex items-center gap-2">
                <Check aria-hidden="true" className="text-success" size={16} />
                No app download required
              </span>
              <span className="inline-flex items-center gap-2">
                <Check aria-hidden="true" className="text-success" size={16} />
                Update the profile, keep the card
              </span>
            </div>
          </div>
          <NfcExperience />
        </div>
      </section>
      <section
        id="profile-experience"
        className="border-y border-white/10 bg-surface-inverse text-text-on-dark"
      >
        <div className="content-shell py-16 sm:py-20 lg:py-24">
          <div className="grid gap-12 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-20">
            <div>
              <h2 className="page-title max-w-[13ch]">
                The card is physical. The destination keeps changing.
              </h2>
              <p className="body-text mt-5 max-w-[34rem] text-white/70">
                The NFC card handles the handoff. Your profile does the work after the tap, so the details you share can stay useful as your work changes.
              </p>
            </div>
            <div className="border-t border-white/15">
              <div className="grid gap-0 md:grid-cols-3">
                <div className="border-b border-white/15 py-6 md:border-b-0 md:border-r md:pr-7">
                  <p className="font-mono text-xs uppercase tracking-[0.14em] text-brand-soft">
                    Physical card
                  </p>
                  <p className="mt-3 text-base font-semibold leading-6 text-white">
                    A compact object someone can tap in a conversation.
                  </p>
                </div>
                <div className="border-b border-white/15 py-6 md:border-b-0 md:border-r md:px-7">
                  <p className="font-mono text-xs uppercase tracking-[0.14em] text-brand-soft">
                    Digital profile
                  </p>
                  <p className="mt-3 text-base font-semibold leading-6 text-white">
                    A browser-based place for the information that matters next.
                  </p>
                </div>
                <div className="py-6 md:pl-7">
                  <p className="font-mono text-xs uppercase tracking-[0.14em] text-brand-soft">
                    One handoff
                  </p>
                  <p className="mt-3 text-base font-semibold leading-6 text-white">
                    A simpler route from first hello to a saved contact.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
      <section id="how-it-works" className="content-shell scroll-mt-32 py-16 sm:py-20 lg:py-24">
        <div className="max-w-2xl">
          <h2 className="page-title">Tap. View. Connect.</h2>
          <p className="body-text mt-4 text-text-secondary">
            The experience stays short because the important part is the conversation—not learning another app.
          </p>
        </div>
        <ol className="mt-10 grid gap-0 border-t border-border md:grid-cols-3">
          {steps.map((step, index) => <li
            className={`border-b border-border py-6 md:border-b-0 md:pr-8 ${index > 0 ? "md:border-l md:pl-8" : ""}`}
            key={step.name}
          >
            <p className="font-mono text-sm font-semibold tracking-[0.08em] text-brand">
              0
              {index + 1}
            </p>
            <h3 className="mt-5 text-xl font-bold tracking-[-0.025em]">{step.name}</h3>
            <p className="body-text mt-3 text-text-secondary">{step.text}</p>
          </li>)}
        </ol>
      </section>
      <section id="customize" className="scroll-mt-32 border-t border-border bg-surface-muted">
        <div className="content-shell py-16 sm:py-20 lg:py-24">
          <div className="grid gap-12 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-20">
            <div>
              <h2 className="page-title max-w-[12ch]">Make the profile fit the work.</h2>
              <p className="body-text mt-5 max-w-[34rem] text-text-secondary">
                The owner editor is built around the information a new contact actually needs. Choose the parts that make your introduction useful, then keep them current.
              </p>
              <p className="caption-text mt-6 max-w-[34rem] text-text-muted">
                These are the capabilities currently supported by the product. Custom background uploads and analytics are not part of this experience today.
              </p>
            </div>
            <div className="grid border-t border-border sm:grid-cols-2">
              {capabilities.map((capability, index) => <article
                className={`border-b border-border py-6 sm:pr-7 ${index % 2 === 1 ? "sm:border-l sm:pl-7" : ""}`}
                key={capability.title}
              >
                <h3 className="text-lg font-bold tracking-[-0.02em]">{capability.title}</h3>
                <p className="mt-2 text-sm leading-6 text-text-secondary">{capability.description}</p>
                <ul className="mt-4 space-y-2 text-sm font-semibold text-text-primary">
                  {capability.items.map((item) => <li className="flex items-start gap-2.5" key={item}>
                    <Check aria-hidden="true" className="mt-0.5 shrink-0 text-success" size={16} />
                    <span>{item}</span>
                  </li>)}
                </ul>
              </article>)}
            </div>
          </div>
        </div>
      </section>
      <section className="content-shell py-16 sm:py-20 lg:py-24">
        <div
          className="grid gap-8 border border-border bg-surface-inverse p-6 text-text-on-dark shadow-[var(--shadow-md)] sm:p-10 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end lg:gap-12 lg:p-12"
        >
          <div>
            <h2 className="page-title max-w-[14ch]">Give the next connection somewhere to go.</h2>
            <p className="body-text mt-5 max-w-[38rem] text-white/70">
              Explore the live card experience, then decide what your own profile should make easier to remember.
            </p>
          </div>
          <Link
            href="/card/demo"
            className="btn btn-secondary w-full bg-white text-surface-inverse hover:bg-brand-soft sm:w-auto"
          >
            Explore the live card
            <ArrowRight aria-hidden="true" size={17} />
          </Link>
        </div>
      </section>
      <footer className="border-t border-border">
        <div
          className="content-shell flex flex-col gap-7 py-8 sm:flex-row sm:items-center sm:justify-between sm:py-10"
        >
          <div>
            <BrandLockup compact />
            <p className="caption-text mt-2 text-text-muted">Connect smarter. Share instantly.</p>
          </div>
          <nav
            className="flex flex-wrap gap-x-6 gap-y-3 text-sm font-semibold text-text-secondary"
            aria-label="Footer navigation"
          >
            <a className="hover:text-text-primary" href="#how-it-works">How it works</a>
            <a className="hover:text-text-primary" href="#customize">Customize</a>
            <Link className="hover:text-text-primary" href="/privacy">Privacy Policy</Link>
            <Link className="hover:text-text-primary" href="/terms">Terms of Service</Link>
          </nav>
        </div>
        <div
          className="content-shell border-t border-border py-4 text-xs text-text-muted sm:flex sm:justify-between"
        >
          <p>© 2026 Tapbayan Cards. All rights reserved.</p>
          <p className="mt-1 sm:mt-0">Digital identity, made useful.</p>
        </div>
      </footer>
    </main>;
}
