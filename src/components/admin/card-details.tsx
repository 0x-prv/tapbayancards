"use client";
import { ArrowLeft, ExternalLink, KeyRound, LockKeyhole, Power, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AdminNotice, formatAdminTimestamp, formatAuditAction } from "@/components/admin/admin-feedback";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { CopyButton } from "@/components/admin/copy-button";
import { STATUS_LABELS, STATUS_STYLES } from "@/components/admin/mock-data";
export function CardDetails({ card, audit }: any) {
    const [notice, setNotice] = useState<any | undefined>();
    const [busy, setBusy] = useState(false);
    const [recoveryBusy, setRecoveryBusy] = useState(false);
    const [recoveryUrl, setRecoveryUrl] = useState("");
    const [recoveryExpiresAt, setRecoveryExpiresAt] = useState("");
    const [ownerLinkBusy, setOwnerLinkBusy] = useState(false);
    const [ownerUrl, setOwnerUrl] = useState("");
    const [confirmingRevoke, setConfirmingRevoke] = useState(false);
    const publicPath = card.publicSlug ? `/card/${card.publicSlug}` : "";
    async function revoke() {
        if (card.status === "revoked") return;
        setBusy(true);
        setNotice(undefined);
        try {
            const response = await fetch(`/api/admin/cards/${encodeURIComponent(card.id)}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: "revoked" }) });
            const body = await response.json().catch(() => null);
            if (!response.ok || !body?.success) throw new Error(body?.error || "Unable to revoke card. Try again.");
            setConfirmingRevoke(false);
            setNotice({ tone: "success", message: "Card revoked. Refreshing its current status." });
            window.location.reload();
        } catch (error) {
            setNotice({ tone: "error", message: error instanceof Error ? error.message : "Unable to revoke card. Try again." });
        } finally{
            setBusy(false);
        }
    }
    async function generateRecovery() {
        setRecoveryBusy(true);
        setRecoveryUrl("");
        setRecoveryExpiresAt("");
        setNotice(undefined);
        try {
            const response = await fetch(`/api/admin/cards/${encodeURIComponent(card.id)}/recovery`, { method: "POST", credentials: "same-origin" });
            const body = await response.json().catch(() => null);
            if (!response.ok || !body?.success || !body.recoveryUrl) throw new Error(body?.error || "Unable to create a recovery link. Try again.");
            setRecoveryUrl(body.recoveryUrl);
            setRecoveryExpiresAt(body.expiresAt ?? "");
            setNotice({ tone: "success", message: "One-time recovery link created. Copy it before leaving this page." });
        } catch (error) {
            setNotice({ tone: "error", message: error instanceof Error ? error.message : "Unable to create a recovery link. Try again." });
        } finally{
            setRecoveryBusy(false);
        }
    }
    async function generateOwnerLink() {
        setOwnerLinkBusy(true);
        setOwnerUrl("");
        setNotice(undefined);
        try {
            const response = await fetch(`/api/admin/cards/${encodeURIComponent(card.id)}/owner-link`, { method: "POST", credentials: "same-origin" });
            const body = await response.json().catch(() => null);
            if (!response.ok || !body?.success || !body.ownerUrl) throw new Error(body?.error || "Unable to create an owner link. Try again.");
            setOwnerUrl(body.ownerUrl);
            setNotice({ tone: "success", message: "Permanent owner link created. Copy it now; it will not be shown again." });
        } catch (error) {
            setNotice({ tone: "error", message: error instanceof Error ? error.message : "Unable to create an owner link. Try again." });
        } finally{
            setOwnerLinkBusy(false);
        }
    }
    async function revokeOwnerLink() {
        setOwnerLinkBusy(true);
        setNotice(undefined);
        try {
            const response = await fetch(`/api/admin/cards/${encodeURIComponent(card.id)}/owner-link`, { method: "DELETE", credentials: "same-origin" });
            const body = await response.json().catch(() => null);
            if (!response.ok || !body?.success) throw new Error(body?.error || "Unable to revoke the owner link. Try again.");
            setOwnerUrl("");
            setNotice({ tone: "success", message: "Owner link revoked." });
        } catch (error) {
            setNotice({ tone: "error", message: error instanceof Error ? error.message : "Unable to revoke the owner link. Try again." });
        } finally{
            setOwnerLinkBusy(false);
        }
    }
    return <div className="space-y-8">
      <div className="flex flex-col justify-between gap-5 border-b border-border pb-6 sm:flex-row sm:items-end">
        <div>
          <Link href="/admin/cards" className="btn btn-quiet min-h-11 px-0 text-sm">
            <ArrowLeft aria-hidden="true" size={16} /> Back to cards
          </Link>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <h1 className="page-title text-text-primary">{card.id}</h1>
            <span className={`rounded-tap-sm px-3 py-1.5 text-xs font-bold ${STATUS_STYLES[card.status as keyof typeof STATUS_STYLES]}`}>
              {STATUS_LABELS[card.status as keyof typeof STATUS_LABELS]}
            </span>
          </div>
          <p className="mt-3 text-sm text-text-secondary">
            {card.label ?? "Unlabeled card"}
             · {card.industry}
          </p>
        </div>
        <div className="flex items-start gap-3 border border-warning/25 bg-warning-surface p-3 text-sm leading-5 text-warning sm:max-w-xs">
          <LockKeyhole aria-hidden="true" className="mt-0.5 shrink-0" size={16} />
          <span>Provisioning secrets are not recoverable.</span>
        </div>
      </div>
      {notice ? <AdminNotice tone={notice.tone}>{notice.message}</AdminNotice> : null}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-8">
          <CardFacts card={card} />
          <PublicDestination publicPath={publicPath} active={card.status === "active"} />
          <OwnerLinkPanel card={card} ownerUrl={ownerUrl} busy={ownerLinkBusy} onGenerate={generateOwnerLink} onRevoke={revokeOwnerLink} />
          <RecoveryPanel card={card} recoveryUrl={recoveryUrl} recoveryExpiresAt={recoveryExpiresAt} busy={recoveryBusy} onGenerate={generateRecovery} />
          <DangerZone revoked={card.status === "revoked"} busy={busy} onRevoke={() => setConfirmingRevoke(true)} />
        </div>
        <AuditHistory audit={audit} />
      </div>
      <ConfirmDialog open={confirmingRevoke} title="Revoke this card?" description="Revocation is persistent and prevents future activation. Confirm only if this card should no longer be used." confirmLabel="Revoke card" busy={busy} onClose={() => setConfirmingRevoke(false)} onConfirm={() => void revoke()} />
    </div>;
}
function OwnerLinkPanel({ card, ownerUrl, busy, onGenerate, onRevoke }: any) {
    const available = card.status === "active" && card.ownerAssigned;
    return <section aria-labelledby="owner-link-heading">
      <div className="border-b border-border pb-4">
        <h2 id="owner-link-heading" className="section-title">Permanent owner link</h2>
        <p className="mt-1 max-w-[60ch] text-sm leading-6 text-text-secondary">
          This private link can restore owner access repeatedly. Generate a replacement to invalidate the previous link, or revoke it at any time.
        </p>
      </div>
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" onClick={onGenerate} disabled={busy || !available} className="btn btn-outline min-h-12">
          <KeyRound aria-hidden="true" size={16} />
          {busy ? "Working…" : "Generate or regenerate"}
        </button>
        <button type="button" onClick={onRevoke} disabled={busy || !available} className="btn btn-secondary min-h-12">
          Revoke link
        </button>
      </div>
      {!available ? <p className="mt-3 text-sm text-text-secondary">
        Available only for active cards with a claimed owner.
      </p> : null}
      {ownerUrl ? <div className="mt-5 border border-warning/30 bg-warning-surface p-4">
        <p className="text-sm font-bold text-warning">Private link — copy and store securely</p>
        <code className="mt-2 block break-all text-xs leading-5 text-text-primary">{ownerUrl}</code>
        <CopyButton value={ownerUrl} label="Copy owner link" className="mt-3" />
      </div> : null}
    </section>;
}
function CardFacts({ card }: any) {
    const facts = [
        [
            "Card ID",
            card.id
        ],
        [
            "Public slug",
            card.publicSlug ?? "Not assigned"
        ],
        [
            "Industry",
            card.industry
        ],
        [
            "Owner",
            card.ownerName ?? "Not assigned"
        ],
        [
            "Assignment",
            card.ownerAssigned ? "Assigned" : "Unclaimed"
        ],
        [
            "Created",
            formatAdminTimestamp(card.createdAt)
        ],
        [
            "Last updated",
            formatAdminTimestamp(card.updatedAt)
        ],
        [
            "Revoked",
            card.revokedAt ? formatAdminTimestamp(card.revokedAt) : "Not revoked"
        ]
    ];
    return <section aria-labelledby="card-facts-heading">
      <h2 id="card-facts-heading" className="section-title">Card record</h2>
      <dl className="mt-4 divide-y divide-border border-y border-border sm:grid sm:grid-cols-2 sm:divide-y-0 sm:divide-x">
        {facts.map(([label, value]) => <div className="min-w-0 py-4 sm:px-4 sm:odd:border-b sm:even:border-b" key={label}>
          <dt className="text-sm font-semibold text-text-secondary">{label}</dt>
          <dd className="mt-1 break-words text-sm font-bold capitalize text-text-primary">{value}</dd>
        </div>)}
      </dl>
    </section>;
}
function PublicDestination({ publicPath, active }: any) {
    return <section aria-labelledby="public-destination-heading">
      <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
        <div>
          <h2 id="public-destination-heading" className="section-title">Public destination</h2>
          <p className="mt-1 text-sm text-text-secondary">
            The stable profile path remains tied to this card.
          </p>
        </div>
        <ShieldAlert aria-hidden="true" className="shrink-0 text-text-muted" size={19} />
      </div>
      {publicPath ? <div className="mt-4 border border-border bg-surface-muted p-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <code className="min-w-0 flex-1 break-all text-sm text-text-primary">{publicPath}</code>
          <div className="flex shrink-0 gap-2">
            <CopyButton value={publicPath} label="Copy path" />
            {active ? <a href={publicPath} target="_blank" rel="noopener noreferrer" className="btn btn-secondary min-h-11">
              <ExternalLink aria-hidden="true" size={14} /> Open
            </a> : null}
          </div>
        </div>
      </div> : <p className="mt-4 text-sm text-text-secondary">
        A public destination will be available after provisioning.
      </p>}
      <p className="mt-3 text-sm leading-6 text-text-secondary">
        The original NFC activation URL is not stored in recoverable form.
      </p>
    </section>;
}
function RecoveryPanel({ card, recoveryUrl, recoveryExpiresAt, busy, onGenerate }: any) {
    const available = card.status === "active" && card.ownerAssigned;
    return <section aria-labelledby="recovery-heading">
      <div className="border-b border-border pb-4">
        <h2 id="recovery-heading" className="section-title">Owner recovery</h2>
        <p className="mt-1 max-w-[60ch] text-sm leading-6 text-text-secondary">
          Generate a short-lived, one-time editing link for the verified card owner.
        </p>
      </div>
      <button type="button" onClick={onGenerate} disabled={busy || !available} className="btn btn-outline mt-4 min-h-12">
        <KeyRound aria-hidden="true" size={16} />
        {busy ? "Creating link…" : "Generate recovery link"}
      </button>
      {!available ? <p className="mt-3 text-sm text-text-secondary">
        Recovery is available only for active cards with a claimed owner.
      </p> : null}
      {recoveryUrl ? <div className="mt-5 border border-success/25 bg-success-surface p-4">
        <p className="text-sm font-bold text-success">One-time link ready</p>
        <code className="mt-2 block break-all text-xs leading-5 text-text-primary">{recoveryUrl}</code>
        {recoveryExpiresAt ? <p className="mt-2 text-sm text-text-secondary">
          Expires {formatAdminTimestamp(recoveryExpiresAt)}
          .
        </p> : null}
        <CopyButton value={recoveryUrl} label="Copy recovery link" className="mt-3" />
      </div> : null}
    </section>;
}
function DangerZone({ revoked, busy, onRevoke }: any) {
    return <section aria-labelledby="danger-zone-heading" className="border-t border-danger/30 pt-6">
      <h2 id="danger-zone-heading" className="section-title text-danger">Administrative action</h2>
      <p className="mt-2 max-w-[60ch] text-sm leading-6 text-text-secondary">
        Revocation is persistent and prevents future activation.
      </p>
      <button type="button" onClick={onRevoke} disabled={busy || revoked} className="btn btn-danger mt-4 min-h-12">
        <Power aria-hidden="true" size={16} />
        {revoked ? "Card revoked" : busy ? "Revoking…" : "Revoke card"}
      </button>
    </section>;
}
function AuditHistory({ audit }: any) {
    return <section aria-labelledby="audit-heading">
      <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
        <div>
          <h2 id="audit-heading" className="section-title">Audit activity</h2>
          <p className="mt-1 text-sm text-text-secondary">A record of changes tied to this card.</p>
        </div>
        <ShieldAlert aria-hidden="true" className="text-text-muted" size={18} />
      </div>
      {audit.length ? <ol className="divide-y divide-border">
        {audit.map((item: any) => <li className="py-4" key={item.id}>
          <p className="text-sm font-bold capitalize text-text-primary">{formatAuditAction(item.action)}</p>
          <p className="mt-1 text-sm text-text-secondary">
            {item.actorType}
             · {item.entityId ?? "system"}
          </p>
          <time dateTime={item.createdAt} className="mt-2 block text-xs text-text-muted">
            {formatAdminTimestamp(item.createdAt)}
          </time>
        </li>)}
      </ol> : <div className="border-b border-border py-10">
        <p className="text-sm font-bold text-text-primary">No card activity recorded yet.</p>
        <p className="mt-1 text-sm leading-6 text-text-secondary">
          Status changes and recovery actions will appear here.
        </p>
      </div>}
    </section>;
}
