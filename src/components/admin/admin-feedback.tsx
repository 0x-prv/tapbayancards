import { AlertCircle, CheckCircle2, Info, TriangleAlert } from "lucide-react";
const NOTICE_META = { error: { Icon: AlertCircle, className: "status-message-error" }, success: { Icon: CheckCircle2, className: "status-message-success" }, warning: { Icon: TriangleAlert, className: "status-message-warning" }, info: { Icon: Info, className: "status-message-info" } };
export function AdminNotice({ tone, children, className = "", role }: any) {
    const meta = NOTICE_META[tone as keyof typeof NOTICE_META];
    return <div className={`status-message ${meta.className} ${className}`.trim()} role={role ?? (tone === "error" ? "alert" : "status")} aria-live={tone === "error" ? "assertive" : "polite"}>
      <meta.Icon aria-hidden="true" size={18} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>;
}
export function formatAdminTimestamp(value: any) {
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return value;
    return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(parsed);
}
export function formatAuditAction(action: any) {
    return action.replaceAll("_", " ").replace(/\b\w/g, (letter: any) => letter.toUpperCase());
}
