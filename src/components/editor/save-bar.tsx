"use client";
import { AlertCircle, Check, RotateCcw, Save, TriangleAlert } from "lucide-react";
import { createPortal } from "react-dom";
const STATUS_META = { success: { Icon: Check, className: "text-success" }, warning: { Icon: TriangleAlert, className: "text-warning" }, error: { Icon: AlertCircle, className: "text-danger" } };

export function SaveBar({ appearance, dirty, saving, disabled = false, status, onSave, onCancel }: any) {
    const visible = dirty || saving || disabled || status?.tone === "error";
    const statusMeta = status ? STATUS_META[status.tone as keyof typeof STATUS_META] : undefined;
    const content = <div className="owner-save-bar">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0" aria-live="polite">
          {status && statusMeta ? <p className={`flex items-start gap-1.5 text-sm font-semibold ${statusMeta.className}`}>
            <statusMeta.Icon aria-hidden="true" size={16} className="mt-0.5 shrink-0" />
            {" "}
            <span>{status.message}</span>
          </p> : <p className="text-sm text-text-secondary">{dirty ? "Unsaved changes" : "All changes saved"}</p>}
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          <button type="button" onClick={onCancel} disabled={!dirty || saving || disabled} className="btn btn-quiet min-h-12 flex-1 sm:flex-none">
            <RotateCcw aria-hidden="true" size={15} /> Cancel
          </button>
          <button type="button" onClick={onSave} disabled={saving || disabled} className="btn btn-primary min-h-12 flex-1 sm:flex-none">
            {saving ? <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : <Save aria-hidden="true" size={15} />}
            {" "}
            {saving ? "Saving Changes…" : disabled ? "Uploads in progress…" : "Save Changes"}
          </button>
        </div>
      </div>
    </div>;
    return !visible || typeof document === "undefined" ? null : createPortal(<div className="manage-theme owner-save-bar-mobile" data-manage-theme={appearance}>{content}</div>, document.body);
}
