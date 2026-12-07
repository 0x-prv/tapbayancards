"use client";
import { ArrowLeft, Check, Inbox, LoaderCircle, Mail, Phone, Search, Trash2 } from "lucide-react";
import Link from "next/link";
import { TapbayanLogo } from "@/components/brand/tapbayan-logo";
import { useEffect, useRef, useState } from "react";
function formattedDate(value: any) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Date unavailable" : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}
function contactLink(lead: any) {
    if (lead.email) return `mailto:${encodeURIComponent(lead.email)}`;
    if (lead.phone) return `tel:${lead.phone.replace(/[^+\d]/g, "")}`;
    return null;
}
export function LeadInbox({ initialData, appearanceMode }: any) {
    const [page, setPage] = useState(initialData);
    const [search, setSearch] = useState("");
    const [appliedSearch, setAppliedSearch] = useState("");
    const [loading, setLoading] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [selectedId, setSelectedId] = useState<any>(null);
    const [selectedLead, setSelectedLead] = useState<any>(null);
    const [detailLoading, setDetailLoading] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const initialSearchEffect = useRef(true);
    const selectedIdRef = useRef<any>(null);
    useEffect(() => {
        if (initialSearchEffect.current) {
            initialSearchEffect.current = false;
            return;
        }
        const controller = new AbortController();
        const timeout = window.setTimeout(() => {
            setLoading(true);
            setError("");
            const params = new URLSearchParams();
            if (appliedSearch) params.set("q", appliedSearch);
            void fetch(`/api/owner/leads?${params.toString()}`, { credentials: "same-origin", cache: "no-store", signal: controller.signal }).then(async (response) => {
                const result = await response.json();
                if (!response.ok || !result.success) throw new Error(result.error || "Lead Inbox could not be loaded.");
                setPage({ leads: result.leads ?? [], nextCursor: result.nextCursor ?? null, unreadCount: result.unreadCount ?? 0 });
            }).catch((loadError) => {
                if (!controller.signal.aborted) setError(loadError instanceof Error ? loadError.message : "Lead Inbox could not be loaded.");
            }).finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });
        }, 280);
        return () => {
            window.clearTimeout(timeout);
            controller.abort();
        };
    }, [
        appliedSearch
    ]);
    async function openLead(id: any) {
        selectedIdRef.current = id;
        setSelectedId(id);
        setSelectedLead(null);
        setDetailLoading(true);
        setError("");
        try {
            const response = await fetch(`/api/owner/leads/${encodeURIComponent(id)}`, { credentials: "same-origin", cache: "no-store" });
            const result = await response.json();
            if (!response.ok || !result.success || !result.lead) throw new Error(result.error || "Contact details could not be opened.");
            if (selectedIdRef.current !== id) return;
            let lead = result.lead;
            if (!lead.readAt) {
                const marked = await fetch(`/api/owner/leads/${encodeURIComponent(id)}`, { method: "PATCH", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ read: true }) });
                const markedResult = await marked.json().catch(() => null);
                if (marked.ok && markedResult?.success) {
                    lead = { ...lead, readAt: markedResult.readAt ?? new Date().toISOString() };
                    setPage((current: any) => ({ ...current, unreadCount: Math.max(0, current.unreadCount - 1), leads: current.leads.map((item: any) => item.id === id ? { ...item, readAt: lead.readAt } : item) }));
                }
            }
            if (selectedIdRef.current === id) setSelectedLead(lead);
        } catch (loadError) {
            setError(loadError instanceof Error ? loadError.message : "Contact details could not be opened.");
        } finally{
            if (selectedIdRef.current === id) setDetailLoading(false);
        }
    }
    async function loadMore() {
        if (!page.nextCursor || loadingMore) return;
        setLoadingMore(true);
        setError("");
        const params = new URLSearchParams({ cursor: page.nextCursor });
        if (appliedSearch) params.set("q", appliedSearch);
        try {
            const response = await fetch(`/api/owner/leads?${params.toString()}`, { credentials: "same-origin", cache: "no-store" });
            const result = await response.json();
            if (!response.ok || !result.success) throw new Error(result.error || "More contacts could not be loaded.");
            setPage((current: any) => ({ leads: [...current.leads, ...result.leads ?? []], nextCursor: result.nextCursor ?? null, unreadCount: result.unreadCount ?? current.unreadCount }));
        } catch (loadError) {
            setError(loadError instanceof Error ? loadError.message : "More contacts could not be loaded.");
        } finally{
            setLoadingMore(false);
        }
    }
    async function toggleRead() {
        if (!selectedLead || busy) return;
        const nextRead = !selectedLead.readAt;
        setBusy(true);
        setError("");
        try {
            const response = await fetch(`/api/owner/leads/${encodeURIComponent(selectedLead.id)}`, { method: "PATCH", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ read: nextRead }) });
            const result = await response.json().catch(() => null);
            if (!response.ok || !result?.success) throw new Error(result?.error || "Contact status could not be updated.");
            const readAt = nextRead ? result.readAt ?? new Date().toISOString() : null;
            setSelectedLead({ ...selectedLead, readAt });
            setPage((current: any) => ({ ...current, unreadCount: Math.max(0, current.unreadCount + (nextRead ? -1 : 1)), leads: current.leads.map((item: any) => item.id === selectedLead.id ? { ...item, readAt } : item) }));
        } catch (saveError) {
            setError(saveError instanceof Error ? saveError.message : "Contact status could not be updated.");
        } finally{
            setBusy(false);
        }
    }
    async function deleteLead() {
        if (!selectedLead || busy || !window.confirm(`Delete ${selectedLead.fullName}'s contact submission? This cannot be undone.`)) return;
        setBusy(true);
        setError("");
        try {
            const response = await fetch(`/api/owner/leads/${encodeURIComponent(selectedLead.id)}`, { method: "DELETE", credentials: "same-origin" });
            const result = await response.json().catch(() => null);
            if (!response.ok || !result?.success) throw new Error(result?.error || "Contact could not be deleted.");
            selectedIdRef.current = null;
            setPage((current: any) => ({ ...current, leads: current.leads.filter((lead: any) => lead.id !== selectedLead.id), unreadCount: Math.max(0, current.unreadCount - (selectedLead.readAt ? 0 : 1)) }));
            setSelectedLead(null);
            setSelectedId(null);
        } catch (deleteError) {
            setError(deleteError instanceof Error ? deleteError.message : "Contact could not be deleted.");
        } finally{
            setBusy(false);
        }
    }
    function submitSearch(event: any) {
        event.preventDefault();
        setAppliedSearch(search.trim().slice(0, 80));
    }
    return <main className={`manage-theme owner-management min-h-dvh public-profile-page public-profile-page--${appearanceMode}`} data-appearance={appearanceMode} data-manage-theme={appearanceMode}>
      <header className="manage-topbar border-b border-border pt-[var(--safe-top)]">
        <div className="content-shell flex min-h-14 items-center justify-between gap-3 py-2">
          <Link href="/my-card" className="flex min-h-11 items-center">
            <TapbayanLogo className="h-11 w-[58px]" appearance={appearanceMode} alt="Tapbayan Cards" />
          </Link>
          <Link href="/my-card" className="btn btn-quiet min-h-11 px-3">
            <ArrowLeft aria-hidden="true" size={16} />
            <span>Back to your card</span>
          </Link>
        </div>
      </header>
      <div className="content-shell owner-lead-inbox-content">
        <div className="owner-lead-inbox-heading">
          <div>
            <h1 className="section-title">Contacts</h1>
            <p className="mt-2 text-sm text-text-secondary">
              People who shared their details through your profile.
            </p>
          </div>
          <span className="owner-lead-inbox-unread">
            <Inbox aria-hidden="true" size={15} />
            {page.unreadCount}
            {" unread"}
          </span>
        </div>
        {error ? <p role="alert" className="owner-lead-inbox-error">{error}</p> : null}
        {selectedId ? <section className="owner-lead-detail" aria-labelledby="lead-detail-heading">
          <button type="button" className="profile-back-link min-h-11" onClick={() => { selectedIdRef.current = null; setSelectedId(null); setSelectedLead(null); setError(""); }}>
            <ArrowLeft aria-hidden="true" size={17} />
            Back to contacts
          </button>
          {detailLoading ? <p className="owner-lead-loading" role="status">
            <LoaderCircle aria-hidden="true" className="animate-spin" size={17} />
            Loading contact…
          </p> : selectedLead ? <>
            <div className="owner-lead-detail-title">
              <div>
                <h2 id="lead-detail-heading" className="section-title">{selectedLead.fullName}</h2>
                <p className="mt-1 text-sm text-text-secondary">
                  Received {formattedDate(selectedLead.createdAt)}
                </p>
              </div>
              <span className={`owner-lead-status${selectedLead.readAt ? "" : " is-unread"}`}>
                {selectedLead.readAt ? "Read" : "Unread"}
              </span>
            </div>
            <dl className="owner-lead-contact-data">
              {selectedLead.email ? <div>
                <dt>Email</dt>
                <dd>
                  <a href={`mailto:${encodeURIComponent(selectedLead.email)}`}>{selectedLead.email}</a>
                </dd>
              </div> : null}
              {selectedLead.phone ? <div>
                <dt>Phone</dt>
                <dd>
                  <a href={`tel:${selectedLead.phone.replace(/[^+\d]/g, "")}`}>{selectedLead.phone}</a>
                </dd>
              </div> : null}
              {selectedLead.company ? <div>
                <dt>Company or organization</dt>
                <dd>{selectedLead.company}</dd>
              </div> : null}
            </dl>
            {selectedLead.message ? <div className="owner-lead-message">
              <h3>Message</h3>
              <p>{selectedLead.message}</p>
            </div> : null}
            <div className="owner-lead-actions">
              {contactLink(selectedLead) ? <a href={contactLink(selectedLead) ?? undefined} className="btn btn-primary min-h-11">
                {selectedLead.email ? <Mail aria-hidden="true" size={16} /> : <Phone aria-hidden="true" size={16} />}
                {selectedLead.email ? "Email contact" : "Call contact"}
              </a> : null}
              <button type="button" disabled={busy} onClick={() => void toggleRead()} className="btn btn-outline min-h-11">
                <Check aria-hidden="true" size={16} />
                Mark as {selectedLead.readAt ? "unread" : "read"}
              </button>
              <button type="button" disabled={busy} onClick={() => void deleteLead()} className="btn btn-danger min-h-11">
                <Trash2 aria-hidden="true" size={16} />
                Delete
              </button>
            </div>
          </> : null}
        </section> : <>
          <form onSubmit={submitSearch} className="owner-lead-search">
            <label htmlFor="lead-search">
              <Search aria-hidden="true" size={17} />
              <span className="sr-only">Search received contacts</span>
            </label>
            <input id="lead-search" value={search} maxLength={80} onChange={(event) => setSearch(event.target.value)} placeholder="Search contacts" className="form-input" />
            <button type="submit" className="btn btn-outline min-h-11">Search</button>
          </form>
          {loading ? <p className="owner-lead-loading" role="status">
            <LoaderCircle aria-hidden="true" className="animate-spin" size={17} />
            Loading contacts…
          </p> : page.leads.length ? <div className="owner-lead-list" aria-label="Received contacts">
            {page.leads.map((lead: any) => <article className={`owner-lead-row${lead.readAt ? "" : " is-unread"}`} key={lead.id}>
              <button type="button" className="owner-lead-open" onClick={() => void openLead(lead.id)}>
                <span className="owner-lead-open-heading">
                  <strong>{lead.fullName}</strong>
                  <time dateTime={lead.createdAt}>{formattedDate(lead.createdAt)}</time>
                </span>
                <span className="owner-lead-open-contact">
                  {lead.email || lead.phone || "No contact details"}
                  {lead.company ? ` · ${lead.company}` : ""}
                </span>
                <span className="owner-lead-open-preview">
                  {lead.messagePreview || "No message included"}
                </span>
                <span className="sr-only">{lead.readAt ? "Read" : "Unread"}</span>
              </button>
              <span aria-hidden="true" className={`owner-lead-dot${lead.readAt ? "" : " is-unread"}`} />
            </article>)}
          </div> : <div className="owner-lead-empty">
            <Inbox aria-hidden="true" size={22} />
            <h2>{appliedSearch ? "No matching contacts" : "No contacts yet"}</h2>
            <p>
              {appliedSearch ? "Try a different name, email, phone, company, or message." : "When someone shares their details through your profile, they will appear here."}
            </p>
          </div>}
          {!loading && page.nextCursor ? <button type="button" onClick={() => void loadMore()} disabled={loadingMore} className="btn btn-outline owner-lead-load-more">
            {loadingMore ? <>
              <LoaderCircle aria-hidden="true" className="animate-spin" size={16} />
              Loading…
            </> : "Load more contacts"}
          </button> : null}
        </>}
      </div>
    </main>;
}
