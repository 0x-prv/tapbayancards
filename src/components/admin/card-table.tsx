"use client";
import { ChevronLeft, ChevronRight, ExternalLink, Search, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AdminNotice, formatAdminTimestamp } from "@/components/admin/admin-feedback";
import { CopyButton } from "@/components/admin/copy-button";
import { ADMIN_CARD_PAGE_SIZE, buildCardDirectoryQuery, getCardDirectoryPageCount } from "@/components/admin/card-table-utils";
import { getPublicThemeOptions } from "@/lib/themes";
import { STATUS_LABELS, STATUS_STYLES } from "@/components/admin/mock-data";
export function CardTable() {
    const [queryInput, setQueryInput] = useState("");
    const [query, setQuery] = useState("");
    const [status, setStatus] = useState<"all" | "active" | "unclaimed" | "revoked">("all");
    const [industry, setIndustry] = useState("all");
    const [page, setPage] = useState(1);
    const [retryKey, setRetryKey] = useState(0);
    const [data, setData] = useState({ cards: [], total: 0, page: 1, pageSize: ADMIN_CARD_PAGE_SIZE });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    useEffect(() => {
        const timer = window.setTimeout(() => {
            setQuery(queryInput.trim());
            setLoading(true);
            setError("");
        }, 280);
        return () => window.clearTimeout(timer);
    }, [
        queryInput
    ]);
    useEffect(() => {
        const controller = new AbortController();
        const params = buildCardDirectoryQuery({ page, query, status, industry });
        fetch(`/api/admin/cards?${params}`, { signal: controller.signal, cache: "no-store" }).then(async (response) => {
            const body = await response.json().catch(() => null);
            if (!response.ok || !body) throw new Error(body?.error || "Unable to load cards. Try again.");
            setData({ cards: body.cards ?? [], total: body.total ?? 0, page: body.page ?? page, pageSize: body.pageSize ?? ADMIN_CARD_PAGE_SIZE });
        }).catch((caught) => {
            if (caught instanceof Error && caught.name !== "AbortError") setError(caught.message);
        }).finally(() => {
            if (!controller.signal.aborted) setLoading(false);
        });
        return () => controller.abort();
    }, [
        industry,
        page,
        query,
        retryKey,
        status
    ]);
    const pageCount = getCardDirectoryPageCount(data.total, data.pageSize);
    const hasFilters = Boolean(queryInput.trim()) || status !== "all" || industry !== "all";
    function clearFilters() {
        setQueryInput("");
        setQuery("");
        setStatus("all");
        setIndustry("all");
        setPage(1);
        setLoading(true);
        setError("");
    }
    return <section aria-labelledby="card-directory-heading" aria-busy={loading} className="border border-border bg-surface shadow-[var(--shadow-sm)]">
      <div className="border-b border-border p-4 sm:p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div>
            <h2 id="card-directory-heading" className="section-title">Card directory</h2>
            <p className="mt-1 text-sm text-text-secondary">Search and filter live D1 card records.</p>
          </div>
          <div className="inline-flex min-h-10 w-fit items-center gap-2 border border-border bg-surface-muted px-3 text-sm font-semibold text-text-secondary">
            <SlidersHorizontal aria-hidden="true" size={15} />
            {data.total}
             result{data.total === 1 ? "" : "s"}
          </div>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(145px,0.35fr)] lg:grid-cols-[minmax(0,1fr)_180px_190px]">
          <div className="form-group">
            <label htmlFor="admin-card-search" className="form-label">Search cards</label>
            <div className="flex min-h-12 items-center gap-2 border border-border-strong bg-surface px-3 focus-within:border-focus focus-within:ring-4 focus-within:ring-focus/15">
              <Search aria-hidden="true" className="shrink-0 text-text-muted" size={16} />
              <input id="admin-card-search" value={queryInput} onChange={(event) => { setQueryInput(event.target.value); setPage(1); setLoading(true); setError(""); }} placeholder="ID, slug, label, or owner" className="min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-text-muted" />
            </div>
          </div>
          <div className="form-group">
            <label htmlFor="admin-card-status" className="form-label">Status</label>
            <select id="admin-card-status" value={status} onChange={(event) => { setStatus(event.target.value as typeof status); setPage(1); setLoading(true); setError(""); }} className="form-input">
              <option value="all">All statuses</option>
              {Object.entries(STATUS_LABELS).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label htmlFor="admin-card-industry" className="form-label">Industry</label>
            <select id="admin-card-industry" value={industry} onChange={(event) => { setIndustry(event.target.value); setPage(1); setLoading(true); setError(""); }} className="form-input">
              <option value="all">All industries</option>
              {getPublicThemeOptions().map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}
            </select>
          </div>
        </div>
      </div>
      {loading ? <InventorySkeleton /> : error ? <div className="p-5">
        <AdminNotice tone="error">
          <p>{error}</p>
          <button type="button" onClick={() => { setRetryKey((current) => current + 1); setLoading(true); setError(""); }} className="btn btn-outline mt-4 min-h-11">
            Try again
          </button>
        </AdminNotice>
      </div> : data.cards.length ? <ul className="divide-y divide-border" aria-label="Card directory results">
        {data.cards.map((card: any) => <CardRow card={card} key={card.id} />)}
      </ul> : <EmptyDirectory filtered={hasFilters} onClear={clearFilters} />}
      {data.total || hasFilters ? <div className="flex flex-col gap-3 border-t border-border px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="text-sm text-text-secondary">
          Page {page}
           of {pageCount}
        </p>
        <div className="flex gap-2">
          <button type="button" disabled={page === 1 || loading} onClick={() => { setPage((current) => current - 1); setLoading(true); }} aria-label="Previous page" className="btn btn-outline min-h-11 w-11 p-0">
            <ChevronLeft aria-hidden="true" size={17} />
          </button>
          <button type="button" disabled={page >= pageCount || loading} onClick={() => { setPage((current) => current + 1); setLoading(true); }} aria-label="Next page" className="btn btn-outline min-h-11 w-11 p-0" >
            <ChevronRight aria-hidden="true" size={17} />
          </button>
        </div>
      </div> : null}
    </section>;
}
function InventorySkeleton() {
    return <div className="divide-y divide-border" role="status" aria-label="Loading card inventory">
      <div className="sr-only">Loading card inventory…</div>
      {Array.from({ length: 4 }).map((_, index) => <div className="flex items-center gap-3 px-4 py-5 sm:px-6" key={index}>
        <div className="h-10 w-10 animate-pulse bg-surface-muted" />
        <div className="flex-1 space-y-2">
          <div className="h-4 w-32 animate-pulse bg-surface-muted" />
          <div className="h-3 w-48 max-w-full animate-pulse bg-surface-muted" />
        </div>
      </div>)}
    </div>;
}
function EmptyDirectory({ filtered, onClear }: any) {
    return <div className="border-b border-border px-5 py-14 text-center">
      <Search aria-hidden="true" className="mx-auto text-brand" size={23} />
      <h3 className="mt-4 text-base font-bold text-text-primary">
        {filtered ? "No cards match those filters." : "No cards provisioned yet."}
      </h3>
      <p className="mx-auto mt-2 max-w-[42ch] text-sm leading-6 text-text-secondary">
        {filtered ? "Try a broader search or clear one of the filters." : "Create your first batch to start building the inventory."}
      </p>
      {filtered ? <button type="button" onClick={onClear} className="btn btn-outline mt-5 min-h-11">
        Clear filters
      </button> : <Link href="/admin/cards/new" className="btn btn-primary mt-5 min-h-11">Provision cards</Link>}
    </div>;
}
function CardRow({ card }: any) {
    const publicUrl = card.publicSlug ? `/card/${card.publicSlug}` : "";
    const canOpenPublicCard = card.status === "active" && Boolean(card.publicSlug);
    return <li className="flex flex-col gap-4 px-4 py-5 sm:flex-row sm:items-center sm:px-6">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <div aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center bg-surface-muted font-mono text-xs font-bold text-text-secondary">
          {card.id.slice(-2)}
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/admin/cards/${card.id}`} className="break-all text-sm font-bold text-text-primary hover:text-brand">
              {card.id}
            </Link>
            <span className={`rounded-tap-sm px-2 py-1 text-xs font-bold ${STATUS_STYLES[card.status as keyof typeof STATUS_STYLES]}`}>
              {STATUS_LABELS[card.status as keyof typeof STATUS_LABELS]}
            </span>
          </div>
          <p className="mt-1 break-words text-sm text-text-secondary">
            {card.ownerName ?? "Unclaimed card"}
             · {card.label ?? card.industry}
          </p>
          <p className="mt-1 text-xs text-text-muted">
            Updated {formatAdminTimestamp(card.updatedAt)}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
        {publicUrl ? <CopyButton value={publicUrl} label="Copy public URL" /> : null}
        {canOpenPublicCard ? <a href={`/card/${card.publicSlug}`} target="_blank" rel="noopener noreferrer" className="btn btn-secondary min-h-11">
          <ExternalLink aria-hidden="true" size={14} /> Open public card
        </a> : null}
        <Link href={`/admin/cards/${card.id}`} aria-label={`Open details for ${card.id}`} className="btn btn-outline min-h-11">Details 
          <ChevronRight aria-hidden="true" size={15} />
        </Link>
      </div>
    </li>;
}
