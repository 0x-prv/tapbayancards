"use client";
import { useEffect, useRef } from "react";
export function ConfirmDialog({ open, title, description, confirmLabel, busy, onConfirm, onClose }: any) {
    const dialogRef = useRef<any>(null);
    const cancelRef = useRef<any>(null);
    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        if (open && !dialog.open) dialog.showModal();
        if (!open && dialog.open) dialog.close();
        if (open) cancelRef.current?.focus();
    }, [
        open
    ]);
    return <dialog ref={dialogRef} aria-labelledby="confirm-dialog-title" aria-describedby="confirm-dialog-description" onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }} className="m-auto w-[calc(100%-32px)] max-w-md border border-border bg-surface p-0 text-text-primary shadow-[var(--shadow-lg)] backdrop:bg-surface-inverse/50">
      <div className="p-5 sm:p-6">
        <h2 id="confirm-dialog-title" className="section-title">{title}</h2>
        <p id="confirm-dialog-description" className="body-text mt-3 text-text-secondary">{description}</p>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button ref={cancelRef} type="button" onClick={onClose} disabled={busy} className="btn btn-outline min-h-11">
            Keep card
          </button>
          <button type="button" onClick={onConfirm} disabled={busy} className="btn btn-danger min-h-11">
            {busy ? "Revoking…" : confirmLabel}
          </button>
        </div>
      </div>
    </dialog>;
}
