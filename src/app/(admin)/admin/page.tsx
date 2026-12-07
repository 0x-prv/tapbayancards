import { ArrowRight, Clock3, Plus } from "lucide-react";
import Link from "next/link";
import { AdminNotice, formatAdminTimestamp, formatAuditAction } from "@/components/admin/admin-feedback";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AdminStats, ActivityIcon } from "@/components/admin/admin-stats";
import { AdminShell } from "@/components/admin/admin-shell";
import { listAuditLogs } from "@/lib/db/audit";
import { getCardStats } from "@/lib/db/cards";
import { MissingD1BindingError } from "@/lib/db/client";
export default async function AdminOverviewPage() {
    let stats = null;
    let activity: any[] = [];
    let error = "";
    try {
        [stats, activity] = await Promise.all([
            getCardStats(),
            listAuditLogs({ limit: 8 })
        ]);
    } catch (caught) {
        error = caught instanceof MissingD1BindingError ? "Database binding is not configured." : "Unable to load the live dashboard. Try refreshing the page.";
    }
    const counts = stats ?? { active: 0, unclaimed: 0, revoked: 0 };
    return <AdminShell active="overview">
      <div className="space-y-8">
        <AdminPageHeader title="Keep every card accounted for." description="A live view of your Tapbayan card inventory and recent administrative activity." action={<Link href="/admin/cards/new" className="btn btn-primary min-h-12"> <Plus aria-hidden="true" size={16} /> {" Provision cards"} </Link>} />
        {error ? <AdminNotice tone="error">{error}</AdminNotice> : null}
        {stats ? <AdminStats total={stats.total} counts={counts} /> : null}
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
          <ActivityPanel activity={activity} available={Boolean(stats)} />
          <QuickActions />
        </div>
        {stats ? <InventorySnapshot counts={counts} /> : null}
      </div>
    </AdminShell>;
}
function ActivityPanel({ activity, available }: any) {
    return <section aria-labelledby="recent-activity-heading">
      <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
        <div>
          <h2 id="recent-activity-heading" className="section-title">Recent activity</h2>
          <p className="mt-1 text-sm text-text-secondary">The latest administrative changes.</p>
        </div>
        <Clock3 aria-hidden="true" className="text-text-muted" size={18} />
      </div>
      {!available ? <div className="border-b border-border py-10">
        <p className="text-sm font-bold text-text-primary">Activity is unavailable.</p>
        <p className="mt-1 max-w-[48ch] text-sm leading-6 text-text-secondary">
          Refresh the workspace after the data service is available.
        </p>
      </div> : activity.length ? <ol className="divide-y divide-border">
        {activity.map((item: any) => <li className="flex items-start gap-3 py-4" key={item.id}>
          <ActivityIcon tone={item.action.includes("revok") ? "danger" : item.action.includes("provision") ? "warning" : "purple"} />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold capitalize text-text-primary">
              {formatAuditAction(item.action)}
            </p>
            <p className="mt-1 text-sm text-text-secondary">
              {item.entityType}
               · {item.entityId ?? "system"}
            </p>
          </div>
          <time dateTime={item.createdAt} className="max-w-32 shrink-0 text-right text-xs leading-5 text-text-muted">
            {formatAdminTimestamp(item.createdAt)}
          </time>
        </li>)}
      </ol> : <div className="border-b border-border py-10">
        <p className="text-sm font-bold text-text-primary">No administrative activity yet.</p>
        <p className="mt-1 max-w-[48ch] text-sm leading-6 text-text-secondary">
          Provision a card or complete an administrative action to start the audit trail.
        </p>
      </div>}
    </section>;
}
function QuickActions() {
    return <section className="border border-border bg-surface p-5" aria-labelledby="quick-actions-heading">
      <h2 id="quick-actions-heading" className="section-title">Next useful action</h2>
      <p className="mt-3 text-sm leading-6 text-text-secondary">
        Prepare a batch when physical cards are ready to be assigned.
      </p>
      <Link href="/admin/cards/new" className="btn btn-primary mt-6 min-h-11 w-full">
        <Plus aria-hidden="true" size={16} /> Open provisioning
      </Link>
      <Link href="/admin/cards" className="btn btn-outline mt-2 min-h-11 w-full">Review inventory 
        <ArrowRight aria-hidden="true" size={15} />
      </Link>
    </section>;
}
function InventorySnapshot({ counts }: any) {
    const items = [
        { label: "Unclaimed", value: counts.unclaimed, detail: "Ready for assignment", tone: "text-warning" },
        { label: "Active", value: counts.active, detail: "Owner profiles live", tone: "text-success" },
        { label: "Revoked", value: counts.revoked, detail: "Review before reuse", tone: "text-danger" }
    ];
    return <section aria-labelledby="inventory-snapshot-heading">
      <div className="flex flex-col justify-between gap-3 border-b border-border pb-4 sm:flex-row sm:items-end">
        <div>
          <h2 id="inventory-snapshot-heading" className="section-title">Inventory snapshot</h2>
          <p className="mt-1 text-sm text-text-secondary">
            A quick view of the states that need attention.
          </p>
        </div>
        <Link href="/admin/cards" className="btn btn-quiet min-h-11 w-fit px-0 text-sm">View all cards 
          <ArrowRight aria-hidden="true" size={14} />
        </Link>
      </div>
      <div className="grid divide-y divide-border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {items.map((item) => <div className="flex items-center justify-between gap-4 py-4 sm:flex-col sm:items-start sm:px-5 sm:first:pl-0" key={item.label}>
          <div>
            <p className={`text-sm font-bold ${item.tone}`}>{item.label}</p>
            <p className="mt-1 text-sm text-text-secondary">{item.detail}</p>
          </div>
          <span className="font-mono text-2xl font-bold text-text-primary">{item.value}</span>
        </div>)}
      </div>
    </section>;
}
