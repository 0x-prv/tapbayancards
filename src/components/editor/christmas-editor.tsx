"use client";
import { Gift, ImagePlus, Plus, Trash2 } from "lucide-react";
import { useId, useRef, type ReactNode } from "react";
import {
  CHRISTMAS_ACCOUNT_LABELS,
  CHRISTMAS_ACCOUNT_TYPES,
  CHRISTMAS_LIMITS,
  createChristmasAccountId,
  DEFAULT_CHRISTMAS_GREETING,
  type ChristmasAccount,
  type ChristmasAccountType,
  type ChristmasMode,
} from "@/types/christmas";

type ChristmasEditorProps = {
  value: ChristmasMode;
  profileName: string;
  error?: string;
  onChange: (next: ChristmasMode) => void;
  /** The payment QR rows, rendered under "QR codes" when the owner shows them. */
  qrSettings?: ReactNode;
  /** What the photo box shows: a new photo waiting to be saved, or the saved one. */
  photoPreviewUrl?: string | null;
  photoBusy?: boolean;
  photoError?: string;
  onPhotoSelect?: (file: File) => void;
  onPhotoRemove?: () => void;
};

export function ChristmasEditor({ value, profileName, error, onChange, qrSettings, photoPreviewUrl, photoBusy, photoError, onPhotoSelect, onPhotoRemove }: ChristmasEditorProps) {
  const photoInputId = useId();
  const photoInput = useRef<HTMLInputElement>(null);
  const update = (changes: Partial<ChristmasMode>) => onChange({ ...value, ...changes });
  const updateAccount = (id: string, changes: Partial<ChristmasAccount>) => update({ accounts: value.accounts.map((account) => account.id === id ? { ...account, ...changes } : account) });
  const addAccount = () => {
    if (value.accounts.length >= CHRISTMAS_LIMITS.accounts) return;
    const used = new Set(value.accounts.map((account) => account.type));
    const type: ChristmasAccountType = !used.has("gcash") ? "gcash" : !used.has("maya") ? "maya" : "bank";
    update({ accounts: [...value.accounts, { id: createChristmasAccountId(), type, accountName: "", accountNumber: "", bankName: "" }] });
  };
  const removeAccount = (id: string) => update({ accounts: value.accounts.filter((account) => account.id !== id) });

  return <section className="christmas-editor space-y-6" aria-labelledby="christmas-heading">
    <div className="flex items-start justify-between gap-4">
      <div>
        <h3 id="christmas-heading" className="section-title flex items-center gap-2 text-text-primary">
          <Gift aria-hidden="true" size={19} />
          Christmas welcome page
        </h3>
        <p className="body-text mt-2 max-w-[58ch] text-text-secondary">
          When this is on, anyone who taps your card sees your Christmas greeting first, with your note and where to send gifts. They can still open your profile from there.
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={value.enabled}
        aria-label={`${value.enabled ? "Turn off" : "Turn on"} Christmas mode`}
        onClick={() => update({ enabled: !value.enabled })}
        className={`relative flex h-11 w-14 shrink-0 items-center rounded-full p-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 ${value.enabled ? "bg-brand" : "bg-border-strong"}`}
      >
        <span aria-hidden="true" className={`h-9 w-9 rounded-full bg-surface shadow-[var(--shadow-xs)] transition-transform ${value.enabled ? "translate-x-3" : "translate-x-0"}`} />
      </button>
    </div>

    {!value.enabled ? <p className="border-y border-dashed border-border-strong py-4 text-sm text-text-secondary">
      Christmas mode is off. Your card opens straight to your profile. You can fill this in now and turn it on when you are ready.
    </p> : null}

    <div className="space-y-5 border-y border-border py-5">
      <div className="form-group">
        <label htmlFor="christmas-greeting" className="form-label">Greeting</label>
        <input id="christmas-greeting" maxLength={CHRISTMAS_LIMITS.greeting} value={value.greeting} onChange={(event) => update({ greeting: event.target.value })} placeholder={DEFAULT_CHRISTMAS_GREETING} className="form-input text-[16px]" />
        <p className="text-xs text-text-secondary">Leave blank to use “{DEFAULT_CHRISTMAS_GREETING}”</p>
      </div>
      <div className="form-group">
        <label htmlFor="christmas-name" className="form-label">Your name on the page</label>
        <input id="christmas-name" maxLength={CHRISTMAS_LIMITS.displayName} value={value.displayName} onChange={(event) => update({ displayName: event.target.value })} placeholder={profileName || "Your name"} className="form-input text-[16px]" />
        <p className="text-xs text-text-secondary">Use a nickname your ninong and ninang know, or leave blank to use your profile name.</p>
      </div>
      <div className="form-group">
        <label htmlFor="christmas-message" className="form-label">Note for your ninong and ninang</label>
        <textarea id="christmas-message" rows={5} maxLength={CHRISTMAS_LIMITS.message} value={value.message} onChange={(event) => update({ message: event.target.value })} placeholder="Salamat po sa lahat ng regalo at pagmamahal ngayong taon. Merry Christmas po!" className="form-input min-h-32 text-[16px]" />
        <p className="text-xs text-text-secondary">{value.message.length}/{CHRISTMAS_LIMITS.message}</p>
      </div>
    </div>

    {onPhotoSelect ? <div className="space-y-3">
      <div>
        <h3 className="font-semibold text-text-primary">Photo with your ninong or ninang <span className="field-requirement">Optional</span></h3>
        <p className="mt-1 text-sm text-text-secondary">Add a picture of you with your ninong or ninang. It shows on your Christmas page under the greeting.</p>
      </div>
      <div className="christmas-photo-field">
        {photoPreviewUrl ? <img className="christmas-photo-preview" src={photoPreviewUrl} alt="Your Christmas page photo" /> : <div className="christmas-photo-empty" aria-hidden="true"><ImagePlus size={26} /></div>}
        <div className="flex flex-wrap gap-2">
          <input ref={photoInput} id={photoInputId} type="file" accept="image/*,.heic,.heif" className="sr-only" disabled={photoBusy} onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) onPhotoSelect(file);
          }} />
          <button type="button" className="btn btn-outline min-h-11" disabled={photoBusy} onClick={() => photoInput.current?.click()}>
            <ImagePlus aria-hidden="true" size={16} />
            {photoBusy ? "Preparing photo…" : photoPreviewUrl ? "Change photo" : "Add photo"}
          </button>
          {photoPreviewUrl && onPhotoRemove ? <button type="button" className="btn btn-quiet min-h-11 text-danger" disabled={photoBusy} onClick={onPhotoRemove}>
            <Trash2 aria-hidden="true" size={16} />
            Remove photo
          </button> : null}
        </div>
      </div>
      <p className="text-xs text-text-secondary">JPG, PNG or HEIC. We resize it to under 2 MB before it is saved. Anyone who opens your Christmas page can see it.</p>
      {photoError ? <p role="alert" className="text-sm font-semibold text-danger">{photoError}</p> : null}
    </div> : null}

    <div className="space-y-4">
      <div>
        <h3 className="font-semibold text-text-primary">Where to send gifts</h3>
        <p className="mt-1 text-sm text-text-secondary">Add your GCash, Maya or bank account. Visitors can copy the number with one tap.</p>
      </div>
      {value.accounts.length ? <ul className="christmas-account-list">
        {value.accounts.map((account, index) => <li key={account.id} className="christmas-account-row">
          <div className="flex items-center justify-between gap-3">
            <strong className="text-sm">Gift account {index + 1}</strong>
            <button type="button" className="btn btn-quiet min-h-11 text-danger" onClick={() => removeAccount(account.id)} aria-label={`Remove gift account ${index + 1}`}>
              <Trash2 aria-hidden="true" size={16} />
              Remove
            </button>
          </div>
          <div className="christmas-account-types" role="group" aria-label={`Account type for gift account ${index + 1}`}>
            {CHRISTMAS_ACCOUNT_TYPES.map((type) => <button key={type} type="button" aria-pressed={account.type === type} className={account.type === type ? "is-selected" : ""} onClick={() => updateAccount(account.id, { type })}>
              {CHRISTMAS_ACCOUNT_LABELS[type]}
            </button>)}
          </div>
          {account.type === "bank" ? <div className="form-group">
            <label htmlFor={`${account.id}-bank`} className="form-label">Bank name</label>
            <input id={`${account.id}-bank`} maxLength={CHRISTMAS_LIMITS.bankName} value={account.bankName} onChange={(event) => updateAccount(account.id, { bankName: event.target.value })} placeholder="BDO, BPI, Landbank…" className="form-input text-[16px]" />
          </div> : null}
          <div className="form-group">
            <label htmlFor={`${account.id}-number`} className="form-label">{account.type === "bank" ? "Account number" : `${CHRISTMAS_ACCOUNT_LABELS[account.type]} number`}</label>
            <input id={`${account.id}-number`} inputMode={account.type === "bank" ? "numeric" : "tel"} autoComplete="off" maxLength={CHRISTMAS_LIMITS.accountNumberInput} value={account.accountNumber} onChange={(event) => updateAccount(account.id, { accountNumber: event.target.value })} placeholder={account.type === "bank" ? "0012 3456 7890" : "0917 123 4567"} className="form-input text-[16px]" />
          </div>
          <div className="form-group">
            <label htmlFor={`${account.id}-name`} className="form-label">Account name <span className="field-requirement">Optional</span></label>
            <input id={`${account.id}-name`} maxLength={CHRISTMAS_LIMITS.accountName} value={account.accountName} onChange={(event) => updateAccount(account.id, { accountName: event.target.value })} placeholder="Name on the account" className="form-input text-[16px]" />
          </div>
        </li>)}
      </ul> : null}
      {value.accounts.length < CHRISTMAS_LIMITS.accounts ? <button type="button" className="btn btn-outline min-h-11" onClick={addAccount}>
        <Plus aria-hidden="true" size={16} />
        Add gift account
      </button> : <p className="text-sm text-text-secondary">You can add up to {CHRISTMAS_LIMITS.accounts} gift accounts.</p>}
      {error ? <p role="alert" className="text-sm font-semibold text-danger">{error}</p> : null}
    </div>

    <div className="space-y-3 border-t border-border pt-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="font-semibold text-text-primary">Show my QR codes</h3>
          <p className="mt-1 text-sm text-text-secondary">Show your payment QR codes on the Christmas page too, even if “Accept payments” is off on your profile. Only QR codes that are switched on are shown.</p>
        </div>
        <label className="receive-payment-switch">
          <span className="sr-only">Show my QR codes on the Christmas page</span>
          <input type="checkbox" checked={value.showQr} onChange={(event) => update({ showQr: event.target.checked })} />
        </label>
      </div>
      {value.showQr ? qrSettings : null}
    </div>
  </section>;
}
