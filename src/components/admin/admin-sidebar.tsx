import { Boxes, LayoutDashboard, PlusCircle } from "lucide-react";
import Link from "next/link";
export function AdminSidebar({ active }: any) {
    return <aside className="hidden w-60 shrink-0 border-r border-border bg-surface px-4 py-8 lg:block">
      <p className="px-3 text-sm font-bold text-text-secondary">Workspace</p>
      <nav className="mt-4 space-y-1" aria-label="Admin navigation">
        <NavItem href="/admin" label="Overview" icon={<LayoutDashboard aria-hidden="true" size={17} />} active={active === "overview"} />
        <NavItem href="/admin/cards" label="Manage cards" icon={<Boxes aria-hidden="true" size={17} />} active={active === "cards"} />
        <NavItem href="/admin/cards/new" label="Provision cards" icon={<PlusCircle aria-hidden="true" size={17} />} active={active === "provision"} />
      </nav>
      <div className="mt-12 border-t border-border pt-5">
        <p className="text-sm font-bold text-text-primary">NFC tools stay separate</p>
        <p className="mt-2 text-sm leading-6 text-text-secondary">
          This workspace prepares card records. NFC writing happens outside Tapbayan.
        </p>
      </div>
    </aside>;
}
function NavItem({ href, label, icon, active }: any) {
    return <Link href={href} aria-current={active ? "page" : undefined} className={`flex min-h-12 items-center gap-3 px-3 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-inset ${active ? "bg-brand-soft text-brand" : "text-text-secondary hover:bg-surface-muted hover:text-text-primary"}`}>
      {icon}
      {label}
    </Link>;
}
