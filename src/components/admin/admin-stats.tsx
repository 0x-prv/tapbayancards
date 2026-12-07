import { Activity, CheckCircle2, CreditCard, UserRound, XCircle } from "lucide-react";
export function AdminStats({ total, counts }: any) {
    const stats = [
        { label: "Total cards", value: total, detail: "Across all batches", icon: CreditCard, tone: "text-brand" },
        { label: "Active", value: counts.active, detail: "Owner-ready profiles", icon: CheckCircle2, tone: "text-success" },
        { label: "Unclaimed", value: counts.unclaimed, detail: "Awaiting an owner", icon: UserRound, tone: "text-warning" },
        { label: "Revoked", value: counts.revoked, detail: "Need review", icon: XCircle, tone: "text-danger" }
    ];
    return <section aria-label="Card inventory summary" className="grid divide-y divide-border border-y border-border sm:grid-cols-2 sm:divide-y-0 xl:grid-cols-4 xl:divide-x">
      {stats.map(({ label, value, detail, icon: Icon, tone }) => <div className="flex min-w-0 items-start gap-3 px-1 py-4 sm:px-4 xl:px-5" key={label}>
        <Icon aria-hidden="true" className={`mt-1 shrink-0 ${tone}`} size={18} />
        <div className="min-w-0">
          <p className="text-sm font-bold text-text-primary">{label}</p>
          <p className="mt-1 font-mono text-2xl font-bold tracking-[-0.02em] text-text-primary">{value}</p>
          <p className="mt-1 text-sm text-text-secondary">{detail}</p>
        </div>
      </div>)}
    </section>;
}
export function ActivityIcon({ tone }: any) {
    const colors = { purple: "text-brand", warning: "text-warning", danger: "text-danger" };
    return <Activity aria-hidden="true" className={`mt-1 shrink-0 ${colors[tone as keyof typeof colors]}`} size={16} />;
}
