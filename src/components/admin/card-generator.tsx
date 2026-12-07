"use client";
import { Download, Hash, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { AdminNotice, formatAdminTimestamp } from "@/components/admin/admin-feedback";
import { CopyButton } from "@/components/admin/copy-button";
import { getPublicThemeOptions } from "@/lib/themes";
export function CardGenerator() {
    const [industry, setIndustry] = useState("default");
    const [label, setLabel] = useState("");
    const [quantity, setQuantity] = useState(1);
    const [cards, setCards] = useState<any[]>([]);
    const [warning, setWarning] = useState("");
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [busy, setBusy] = useState(false);
    async function provision(event: any) {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        setError("");
        setWarning("");
        setSuccess("");
        setCards([]);
        try {
            const response = await fetch("/api/admin/cards", { method: "POST", headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID() }, body: JSON.stringify({ industry, label, quantity }), cache: "no-store" });
            const body = await response.json().catch(() => null);
            if (!response.ok || !body?.success) throw new Error(body?.error || "Unable to provision cards. Try again.");
            const provisioned = body.cards ?? [];
            setCards(provisioned);
            if (body.replayed) setWarning(body.warning || "This request was already completed. Original NFC URLs cannot be recovered.");
            else {
                setSuccess(`${provisioned.length} card record${provisioned.length === 1 ? "" : "s"} created.`);
                setWarning(body.warning || "Save or write these NFC URLs before leaving this page. They cannot be recovered later.");
            }
        } catch (caught) {
            setError(caught instanceof Error ? caught.message : "Unable to provision cards. Try again.");
        } finally{
            setBusy(false);
        }
    }
    function exportUrls() {
        const text = cards.map((item) => `${item.card.id}\t${item.nfcUrl}\t${item.publicUrl}`).join("\n");
        const blob = new Blob([
            `Card ID\tNFC URL\tPublic URL\n${text}`
        ], { type: "text/plain" });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = "tapbayan-nfc-provisioning.txt";
        anchor.click();
        URL.revokeObjectURL(url);
    }
    return <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(360px,0.9fr)]">
      <section aria-labelledby="provision-form-heading" className="border border-border bg-surface p-5 sm:p-6">
        <div className="flex items-start gap-3 border-b border-border pb-5">
          <Hash aria-hidden="true" className="mt-1 shrink-0 text-brand" size={20} />
          <div>
            <h2 id="provision-form-heading" className="section-title">Provision physical cards</h2>
            <p className="mt-1 text-sm leading-6 text-text-secondary">
              Create secure records, then write each returned URL with NFC Tools.
            </p>
          </div>
        </div>
        <form onSubmit={provision} className="mt-6 space-y-5">
          <div className="form-group">
            <label htmlFor="provision-industry" className="form-label">Industry</label>
            <select id="provision-industry" value={industry} onChange={(event) => setIndustry(event.target.value)} className="form-input">
              {getPublicThemeOptions().map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label htmlFor="provision-label" className="form-label">Internal label 
              <span className="font-normal text-text-secondary">(optional)</span>
            </label>
            <input id="provision-label" value={label} onChange={(event) => setLabel(event.target.value)} placeholder="e.g. November batch A" maxLength={160} className="form-input" />
            <p className="text-sm text-text-secondary">
              Used to identify this batch in the admin inventory.
            </p>
          </div>
          <div className="form-group">
            <label htmlFor="provision-quantity" className="form-label">Batch quantity</label>
            <div className="flex items-center gap-4">
              <input id="provision-quantity" type="range" min="1" max="10" value={quantity} onChange={(event) => setQuantity(Number(event.target.value))} className="min-w-0 flex-1 accent-brand" />
              <output htmlFor="provision-quantity" className="flex h-12 w-14 shrink-0 items-center justify-center border border-border bg-surface-muted font-mono text-lg font-bold text-text-primary">
                {quantity}
              </output>
            </div>
            <p className="text-sm text-text-secondary">
              Up to 10 records per request. Newly provisioned cards remain unclaimed.
            </p>
          </div>
          {error ? <AdminNotice tone="error">{error}</AdminNotice> : null}
          <button type="submit" disabled={busy} className="btn btn-primary btn-full min-h-12">
            {busy ? <LoaderCircle aria-hidden="true" className="animate-spin" size={17} /> : <Hash aria-hidden="true" size={17} />}
            {busy ? "Provisioning…" : "Provision cards"}
          </button>
        </form>
      </section>
      <section aria-labelledby="provision-result-heading" className="border border-border bg-surface p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 border-b border-border pb-5 sm:flex-row sm:items-start">
          <div>
            <h2 id="provision-result-heading" className="section-title">Provisioning result</h2>
            <p className="mt-1 text-sm leading-6 text-text-secondary">
              NFC activation URLs are shown only in this authorized response.
            </p>
          </div>
          {cards.length ? <button type="button" onClick={exportUrls} className="btn btn-outline min-h-11 shrink-0">
            <Download aria-hidden="true" size={15} /> Export URLs
          </button> : null}
        </div>
        {success ? <AdminNotice tone="success" className="mt-5">{success}</AdminNotice> : null}
        {warning ? <AdminNotice tone="warning" className="mt-5">{warning}</AdminNotice> : null}
        <div className="mt-5 space-y-4">
          {cards.length ? cards.map((item) => <ProvisionedCardRow item={item} key={item.card.id} />) : <div className="border border-dashed border-border-strong bg-surface-muted p-5">
            <p className="text-sm font-bold text-text-primary">Your generated URLs will appear here.</p>
            <p className="mt-1 text-sm leading-6 text-text-secondary">
              Save or write them before leaving this page; NFC activation secrets cannot be recovered later.
            </p>
          </div>}
        </div>
      </section>
    </div>;
}
function ProvisionedCardRow({ item }: any) {
    return <article className="border-t border-border pt-4 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-sm font-bold text-text-primary">
          <Hash aria-hidden="true" className="text-brand" size={15} />
          {item.card.id}
        </h3>
        <span className="rounded-tap-sm border border-warning/25 bg-warning-surface px-2 py-1 text-xs font-bold text-warning">
          Unclaimed
        </span>
      </div>
      <p className="mt-2 text-sm text-text-secondary">
        Generated {formatAdminTimestamp(item.card.createdAt)}
         · {item.nfcUrlBytes}
        {" bytes"}
      </p>
      <div className="mt-3 space-y-3">
        <SecretUrlRow label="NFC activation URL" value={item.nfcUrl} />
        <SecretUrlRow label="Public destination" value={item.publicUrl} />
      </div>
    </article>;
}
function SecretUrlRow({ label, value }: any) {
    return <div className="border border-border bg-surface-muted p-3">
      <p className="text-xs font-bold text-text-secondary">{label}</p>
      <div className="mt-2 flex min-w-0 items-start gap-3">
        <code className="min-w-0 flex-1 break-all text-xs leading-5 text-text-primary">{value}</code>
        <CopyButton value={value} label="Copy" className="shrink-0" />
      </div>
    </div>;
}
