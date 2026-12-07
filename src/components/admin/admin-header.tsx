import { ArrowUpRight, Boxes, LayoutDashboard, PlusCircle, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { AdminLogoutButton } from "@/components/admin/admin-logout-button";
import { TapbayanLogo } from "@/components/brand/tapbayan-logo";
export function AdminHeader({ active }: any) {
    return <header className="border-b border-border bg-surface">
      <div className="mx-auto flex min-h-16 w-full max-w-[var(--layout-admin-max)] items-center justify-between gap-3 px-4 py-3 sm:min-h-20 sm:px-6 lg:px-8">
        <Link href="/admin" className="flex min-h-11 min-w-0 items-center gap-2.5" aria-label="Tapbayan Cards admin home">
          <TapbayanLogo className="h-11 w-[58px]" appearance="light" alt="Tapbayan Cards" />
          <span className="truncate text-base font-extrabold tracking-[-0.02em] sm:text-lg">Admin</span>
        </Link>
        <div className="flex shrink-0 items-center gap-2">
          <span className="hidden items-center gap-1.5 border border-brand/25 bg-brand-soft px-3 py-1.5 text-xs font-bold text-brand sm:inline-flex">
            <ShieldCheck aria-hidden="true" size={13} /> Authenticated
          </span>
          <AdminLogoutButton />
          <Link href="/" aria-label="Exit admin to homepage" className="btn btn-outline min-h-11 w-11 p-0 sm:w-auto sm:px-3">
            <span className="hidden sm:inline">Exit admin</span>
            <ArrowUpRight aria-hidden="true" size={14} />
          </Link>
        </div>
      </div>
      <nav className="mx-auto grid w-full max-w-[var(--layout-admin-max)] grid-cols-3 gap-1 border-t border-border px-4 py-2 sm:gap-2 sm:px-6 lg:hidden" aria-label="Admin navigation">
        <MobileNav href="/admin" label="Overview" icon={LayoutDashboard} active={active === "overview"} />
        <MobileNav href="/admin/cards" label="Cards" icon={Boxes} active={active === "cards"} />
        <MobileNav href="/admin/cards/new" label="Provision" icon={PlusCircle} active={active === "provision"} />
      </nav>
    </header>;
}
function MobileNav({ href, label, icon: Icon, active }: any) {
    return <Link href={href} aria-current={active ? "page" : undefined} className={`flex min-h-11 items-center justify-center gap-1.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-inset ${active ? "bg-brand-soft text-brand" : "text-text-secondary hover:bg-surface-muted hover:text-text-primary"}`}>
      <Icon aria-hidden="true" size={15} />
      {label}
    </Link>;
}
