"use client";
import { useState } from "react";
import type { Ref } from "react";
import { imageAdjustmentStyle } from "@/lib/image-adjustment-style";
import type { ImageAdjustment } from "@/types/image-adjustment";
import type { ProfilePhotoShape } from "@/types/profile";

type ProfilePhotoImageProps = {
  src: string;
  adjustment?: ImageAdjustment;
  alt?: string;
  imageRef?: Ref<HTMLImageElement>;
  onError?: () => void;
};

type ProfilePhotoProps = {
  name: string;
  imageUrl?: string | null;
  adjustment?: ImageAdjustment;
  shape?: ProfilePhotoShape;
  softFade?: boolean;
};
/* eslint-disable @next/next/no-img-element */ function getInitials(name: string): string {
    return name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part: string) => part[0]).join("").toUpperCase() || "TC";
}
export function ProfilePhotoImage({ src, adjustment, alt = "", imageRef, onError }: ProfilePhotoImageProps) {
    return <img ref={imageRef} className="profile-photo-image" src={src} alt={alt} width={200} height={200} loading="eager" decoding="async" draggable={false} onError={onError} style={imageAdjustmentStyle(adjustment)} />;
}
export function ProfilePhoto({ name, imageUrl, adjustment, shape = "square", softFade = false }: ProfilePhotoProps) {
    const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);
    const imageFailed = Boolean(imageUrl && failedImageUrl === imageUrl);
    return <div className={`profile-photo profile-photo--${shape}${softFade ? " profile-photo--soft-fade" : ""}`}>
      {imageUrl && !imageFailed ? <ProfilePhotoImage src={imageUrl} adjustment={adjustment} alt={`${name} profile`} onError={() => setFailedImageUrl(imageUrl)} /> : <span role="img" aria-label={`${name} profile photo`}>{getInitials(name)}</span>}
    </div>;
}
