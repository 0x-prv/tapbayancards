"use client";
/* eslint-disable @next/next/no-img-element */ import { useState } from "react";
import { GalleryImageViewer } from "@/components/profile/gallery-image-viewer";
import { SwipeRail } from "@/components/profile/swipe-rail";
export function GalleryPhotos({ photos, label }: any) {
    const [selectedPhoto, setSelectedPhoto] = useState<any>(null);
    const closeViewer = () => setSelectedPhoto(null);
    return selectedPhoto !== null ? <GalleryImageViewer photos={photos.map((photo: any) => ({ imageUrl: photo.imageUrl, alt: photo.caption || `${label} photo`, caption: photo.caption || undefined }))} initialIndex={selectedPhoto} label={label} onClose={closeViewer} /> : <SwipeRail label={`${label}. Swipe horizontally to browse photos.`} className={`profile-gallery-preview${photos.length === 1 ? " profile-gallery-preview--single" : ""}`}>
      {photos.map((item: any, index: any) => <figure className="profile-gallery-preview-item" key={item.id}>
        <button type="button" className="profile-gallery-photo-button" aria-label={`View ${item.caption || `${label} photo ${index + 1}`} full screen`} onClick={() => setSelectedPhoto(index)}>
          <img src={item.imageUrl} alt={item.caption || `${label} photo`} loading="lazy" decoding="async" width={item.width} height={item.height} />
        </button>
        {item.caption ? <figcaption>{item.caption}</figcaption> : null}
      </figure>)}
    </SwipeRail>;
}
