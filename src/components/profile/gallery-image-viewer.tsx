"use client";
/* eslint-disable @next/next/no-img-element */ import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
export function GalleryImageViewer({ photos, initialIndex, label, onClose }: any) {
    const closeButton = useRef<any>(null);
    const [activeIndex, setActiveIndex] = useState(initialIndex);
    const onCloseRef = useRef(onClose);
    useEffect(() => {
        onCloseRef.current = onClose;
        closeButton.current?.focus();
        function onKeyDown(event: any) {
            if (event.key === "Escape") onCloseRef.current();
        }
        window.addEventListener("keydown", onKeyDown);
        return () => {
            window.removeEventListener("keydown", onKeyDown);
        };
    }, [
        onClose
    ]);
    return <div className="profile-gallery-viewer" role="dialog" aria-modal="true" aria-label={`${label} photo viewer`} onClick={onClose}>
      <button ref={closeButton} type="button" className="profile-gallery-viewer-close" aria-label="Close image viewer" onClick={onClose}>
        <X aria-hidden="true" size={22} />
      </button>
      <div
        className="profile-gallery-viewer-track"
        onClick={(event) => event.stopPropagation()}
        onTouchStart={(event) => {
                    event.currentTarget.dataset.touchX = String(event.touches[0]?.clientX ?? 0);
                }}
        onTouchEnd={(event) => {
                    const startX = Number(event.currentTarget.dataset.touchX ?? 0);
                    const delta = (event.changedTouches[0]?.clientX ?? startX) - startX;
                    if (Math.abs(delta) > 48 && photos.length > 1) setActiveIndex((index: any) => Math.max(0, Math.min(photos.length - 1, index + (delta < 0 ? 1 : -1))));
                }}
      >
        {photos.map((photo: any, index: any) => <figure className={`profile-gallery-viewer-content${index === activeIndex ? " is-active" : ""}`} aria-hidden={index !== activeIndex} key={`${photo.imageUrl}-${index}`}>
          <img src={photo.imageUrl} alt={photo.alt} decoding="async" />
          {photo.caption ? <figcaption>{photo.caption}</figcaption> : null}
        </figure>)}
      </div>
    </div>;
}
