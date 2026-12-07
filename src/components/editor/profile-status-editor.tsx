"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, X } from "lucide-react";
import { PROFILE_STATUS_DURATIONS, PROFILE_STATUS_ICONS, type ProfileStatus, type ProfileStatusIcon, type ProfileStatusType } from "@/types/profile";
import { ProfileStatusIconView } from "@/components/profile/profile-status-icons";
import { ProfileStatusBubble } from "@/components/profile/profile-status-bubble";
import { ProfilePhoto } from "@/components/profile/profile-photo";
const SUGGESTIONS: Array<{ type: ProfileStatusType; label: string; icon: ProfileStatusIcon }> = [
  { type: "at-work", label: "At work", icon: "briefcase" },
  { type: "available-for-work", label: "Available for work", icon: "circle-check" },
  { type: "open-for-projects", label: "Open for projects", icon: "laptop" },
  { type: "in-a-meeting", label: "In a meeting", icon: "calendar" },
  { type: "away", label: "Away, leave a message", icon: "moon" },
  { type: "traveling", label: "Traveling", icon: "plane" },
  { type: "on-a-break", label: "On a break", icon: "coffee" },
  { type: "at-the-gym", label: "At the gym", icon: "dumbbell" },
  { type: "sleeping", label: "Sleeping", icon: "bed" },
  { type: "song-on-repeat", label: "Song on repeat", icon: "headphones" },
  { type: "custom", label: "Custom status", icon: "message-circle" }
];
const DURATION_LABELS = { "1-hour": "1 hour", "8-hours": "8 hours", "24-hours": "24 hours", "7-days": "7 days", "until-removed": "Until I remove it" };
function suggestedText(type: any, musicTitle: any) {
  return type === "song-on-repeat" ? musicTitle : SUGGESTIONS.find((item) => item.type === type)?.label ?? "";
}
export function ProfileStatusEditor({ value, profileImageUrl, profileName, onChange, onSongOnRepeatChange }: any) {
  const [open, setOpen] = useState(false);
  const [working, setWorking] = useState<ProfileStatus>(() => value);
  const [showIcons, setShowIcons] = useState(false);
  const closeButtonRef = useRef<any>(null);
  const selected = working.type ? SUGGESTIONS.find((item) => item.type === working.type) : undefined;
  const [expiredFor, setExpiredFor] = useState<any>(null);
  const expired = Boolean(value.enabled && value.expiresAt && expiredFor === value.expiresAt);
  const currentLabel = value.type === "custom" ? value.text : value.type === "song-on-repeat" ? "Song on repeat" : value.type ? SUGGESTIONS.find((item) => item.type === value.type)?.label ?? value.text : "";
  const Icon = ProfileStatusIconView;
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement;
    closeButtonRef.current?.focus();
    const manageDialogKeys = (event: any) => {
      if (event.key === "Escape") {
        setOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const dialog = document.querySelector(".profile-status-dialog");
      const focusable = dialog?.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])');
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", manageDialogKeys);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", manageDialogKeys);
      document.body.style.overflow = "";
      (previous as HTMLElement | null)?.focus();
    };
  }, [
    open
  ]);
  useEffect(() => {
    if (!value.enabled || !value.expiresAt) return;
    const remaining = Date.parse(value.expiresAt) - Date.now();
    if (remaining <= 0) return;
    const timer = window.setTimeout(() => setExpiredFor(value.expiresAt), remaining);
    return () => window.clearTimeout(timer);
  }, [
    value.enabled,
    value.expiresAt
  ]);
  function choose(type: ProfileStatusType) {
    const suggestion = SUGGESTIONS.find((item) => item.type === type) ?? SUGGESTIONS[0];
    setWorking((previous) => ({ ...previous, type, text: type === "custom" ? previous.type === "custom" ? previous.text : "" : suggestedText(type, previous.music.title), icon: suggestion.icon, enabled: true, changed: type !== value.type || previous.duration !== value.duration || suggestion.icon !== value.icon || type === "song-on-repeat" && previous.music.title !== value.music.title }));
  }
  function done() {
    const nextText = working.type === "song-on-repeat" ? working.music.title.trim() : working.type === "custom" ? working.text.trim() : selected?.label ?? "";
    if (!working.type || !nextText) {
      setOpen(false);
      return;
    }
    const musicChanged = JSON.stringify(working.music) !== JSON.stringify(value.music);
    const statusChanged = working.type !== value.type || working.text !== value.text || working.icon !== value.icon || working.duration !== value.duration || working.type === "song-on-repeat" && musicChanged;
    const next = { ...working, enabled: true, text: nextText, changed: statusChanged || !value.enabled };
    if (musicChanged || working.type === "song-on-repeat") onSongOnRepeatChange({ ...working.music, enabled: working.type === "song-on-repeat" });
    onChange(next);
    setOpen(false);
  }
  function openEditor(initial = value) {
    setWorking({ ...initial, music: { ...initial.music } });
    setShowIcons(false);
    setOpen(true);
  }
  function toggleEnabled(enabled: any) {
    const isExpired = Boolean(value.expiresAt && expiredFor === value.expiresAt);
    if (enabled && (!value.type || isExpired)) {
      openEditor({ ...value, enabled: true, changed: false });
      return;
    }
    if (!enabled && value.type === "song-on-repeat") onSongOnRepeatChange({ ...value.music, enabled: false });
    onChange({ ...value, enabled, changed: enabled ? value.changed : false });
  }
  function clear() {
    if (!window.confirm("Clear this profile status? Your saved song details will remain available.")) return;
    if (value.type === "song-on-repeat") onSongOnRepeatChange({ ...value.music, enabled: false });
    onChange({ ...value, enabled: false, type: null, text: "", changed: true });
  }
  function renew() {
    if (value.type === "song-on-repeat") onSongOnRepeatChange({ ...value.music, enabled: true });
    onChange({ ...value, enabled: true, changed: true });
  }
  function updateDuration(duration: any) {
    setWorking((previous) => ({ ...previous, duration, changed: true }));
  }
  function updateMusic(changes: any) {
    setWorking((previous) => ({ ...previous, music: { ...previous.music, ...changes }, changed: previous.type === "song-on-repeat" }));
  }
    return <section className="profile-status-settings" aria-labelledby="profile-status-heading">
      <div className="profile-status-settings-head">
        <div>
          <h2 id="profile-status-heading">Profile Status</h2>
          <p>Display your current activity or availability on your profile.</p>
        </div>
        <label className="profile-status-master">
          <span className="sr-only">Show Profile Status publicly</span>
          <input type="checkbox" checked={value.enabled} onChange={(event) => toggleEnabled(event.target.checked)} />
          <span>{value.enabled ? "On" : "Off"}</span>
        </label>
      </div>
      {value.type && value.enabled ? <div className="profile-status-current">
        <div className="profile-status-current-icon">
          <Icon name={value.icon} />
          <span>
            <strong>{currentLabel || "Status"}</strong>
            <small>
              {expired ? "Expired" : value.duration === "until-removed" ? "Until you remove it" : value.expiresAt ? `Expires ${new Date(value.expiresAt).toLocaleString()}` : `Expires in ${DURATION_LABELS[value.duration as keyof typeof DURATION_LABELS]}`}
            </small>
          </span>
        </div>
        <div className="profile-status-controls">
          <button type="button" className="btn btn-outline min-h-11" onClick={() => openEditor()}>
            Edit Status
          </button>
          {expired ? <button type="button" className="btn btn-quiet min-h-11" onClick={renew}>Renew Status</button> : <button type="button" className="btn btn-quiet min-h-11 text-danger" onClick={clear}>
            Clear Status
          </button>}
        </div>
      </div> : null}
      {open && typeof document !== "undefined" ? createPortal(<div className="profile-status-overlay manage-theme" data-manage-theme={document.querySelector(".manage-theme")?.getAttribute("data-manage-theme") ?? "light"} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
        <section className="profile-status-dialog" role="dialog" aria-modal="true" aria-labelledby="profile-status-editor-title">
          <header className="profile-status-dialog-header">
            <button ref={closeButtonRef} type="button" className="status-icon-button" aria-label="Close status editor and discard changes" onClick={() => setOpen(false)}>
              <X size={19} />
            </button>
            <h2 id="profile-status-editor-title">Profile Status</h2>
            <button type="button" className="status-done-button" onClick={done}>Done</button>
          </header>
          <div className="profile-status-dialog-content">
            <div className="profile-status-choice">
              <span className="profile-status-choice-icon"><Icon name={working.icon} /></span>
              <strong>
                {working.type === "custom" ? working.text || "Your status" : working.type === "song-on-repeat" ? "Song on repeat" : selected?.label || "Choose a status"}
              </strong>
              <button type="button" className="profile-status-icon-change" onClick={() => setShowIcons((show) => !show)}>Icon 
                <ChevronDown size={14} />
              </button>
            </div>
            {showIcons ? <div className="profile-status-icon-picker" role="group" aria-label="Choose a status icon">
              {PROFILE_STATUS_ICONS.map((icon) => <button type="button" aria-label={`Select ${icon.replaceAll("-", " ")} icon`} aria-pressed={working.icon === icon} onClick={() => setWorking((previous) => ({ ...previous, icon, changed: true }))} key={icon}>
                <Icon name={icon} size={19} />
              </button>)}
            </div> : null}
            <div className="profile-status-editor-options">
              <label>
                Duration
                <select value={working.duration} onChange={(event) => updateDuration(event.target.value)}>
                  {PROFILE_STATUS_DURATIONS.map((duration) => <option value={duration} key={duration}>{DURATION_LABELS[duration]}</option>)}
                </select>
              </label>
              <span className="profile-status-public-label">Public</span>
            </div>
            <h3 className="profile-status-suggestions-title">Suggestions</h3>
            <div className="profile-status-suggestions" role="listbox" aria-label="Choose a profile status">
              {SUGGESTIONS.map((item) => <button type="button" role="option" aria-selected={working.type === item.type} onClick={() => choose(item.type)} key={item.type}>
                <Icon name={item.icon} />
                <span>{item.label}</span>
                {working.type === item.type ? <Check className="status-check" size={17} /> : null}
              </button>)}
            </div>
            {working.type === "custom" ? <label className="profile-status-custom-field">
              Custom status
              <input autoFocus maxLength={60} value={working.text} placeholder="Currently accepting clients" onChange={(event) => setWorking((previous) => ({ ...previous, text: event.target.value, changed: true }))} />
            </label> : null}
            {working.type === "song-on-repeat" ? <div className="profile-status-music-fields">
              <label>
                Song title
                <input maxLength={100} value={working.music.title} placeholder="Glimpse of Us" onChange={(event) => updateMusic({ title: event.target.value })} />
              </label>
              <label>
                Artist (optional)
                <input maxLength={80} value={working.music.artist} placeholder="Joji" onChange={(event) => updateMusic({ artist: event.target.value })} />
              </label>
              <label>
                Music link (optional)
                <input
                  maxLength={2048}
                  value={working.music.url}
                  placeholder="https://open.spotify.com/..."
                  onChange={(event) => updateMusic({ url: event.target.value })}
                />
                <small>Spotify, Apple Music, YouTube, or YouTube Music.</small>
              </label>
            </div> : null}
            <div className="profile-status-preview">
              <h3>Preview</h3>
              <div className="profile-status-preview-card">
                <ProfileStatusBubble status={{ ...working, enabled: true, text: working.type === "song-on-repeat" ? working.music.title : working.type === "custom" ? working.text : selected?.label ?? "" }} preview />
                <ProfilePhoto name={profileName} imageUrl={profileImageUrl} shape="circle" softFade={false} />
              </div>
            </div>
          </div>
        </section>
      </div>, document.body) : null}
    </section>;
}
