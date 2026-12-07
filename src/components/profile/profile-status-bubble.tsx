"use client";
import { Music2 } from "lucide-react";
import { useEffect, useState } from "react";
import { ProfileStatusIconView } from "@/components/profile/profile-status-icons";
export function ProfileStatusBubble({ status, preview = false }: any) {
    const [expiredAt, setExpiredAt] = useState<any>(null);
    useEffect(() => {
        if (!status.enabled || !status.expiresAt) return;
        const remaining = Date.parse(status.expiresAt) - Date.now();
        if (remaining <= 0) return;
        const timer = window.setTimeout(() => setExpiredAt(status.expiresAt), Math.min(remaining, 2147000000));
        return () => window.clearTimeout(timer);
    }, [
        status.enabled,
        status.expiresAt
    ]);
    if (expiredAt === status.expiresAt && !preview) return null;
    if (!status.enabled && !preview) return null;
    if (status.type === "song-on-repeat") {
        const title = status.music.title.trim();
        if (!title) return null;
        const content = <>
          <span className="song-equalizer" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
          <span className="song-status-copy">
            <span className="song-status-label">Song on repeat</span>
            <strong className="song-status-title">{title}</strong>
            {status.music.artist.trim() ? <span className="song-status-artist">{status.music.artist}</span> : null}
          </span>
        </>;
        return <div className="song-bubble-wrap">
          {!preview && status.music.url ? <a className="song-status-bubble" href={status.music.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${title}${status.music.artist ? ` by ${status.music.artist}` : ""} in a music service`}>
            {content}
          </a> : <div className="song-status-bubble" aria-label={`Song on repeat: ${title}${status.music.artist ? ` by ${status.music.artist}` : ""}`}>
            <Music2 className="song-static-icon" aria-hidden="true" size={14} />
            {content}
          </div>}
        </div>;
    }
    if (!status.text.trim()) return null;
    return <div className={`song-bubble-wrap${preview ? " song-bubble-wrap--preview" : ""}`}>
      <div className="profile-status-bubble">
        <ProfileStatusIconView name={status.icon} />
        <span>{status.text}</span>
      </div>
    </div>;
}
