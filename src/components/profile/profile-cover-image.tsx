"use client";

/* Saved custom cover media is shown only when the owner selects custom-photo mode. */
/* eslint-disable @next/next/no-img-element */

import { useState } from "react";
import { imageAdjustmentStyle } from "@/lib/image-adjustment-style";
import type { ImageAdjustment } from "@/types/image-adjustment";

export function ProfileCoverImage({ customImageUrl, adjustment, className }: { customImageUrl?: string; adjustment?: ImageAdjustment; className?: string }) {
  const [failedImageUrl, setFailedImageUrl] = useState<string>();

  return (
    <div className={`profile-cover-image${className ? ` ${className}` : ""}`} aria-hidden="true">
      {customImageUrl && failedImageUrl !== customImageUrl ? <img src={customImageUrl} alt="" width={1600} height={560} loading="eager" decoding="async" style={imageAdjustmentStyle(adjustment)} onError={() => setFailedImageUrl(customImageUrl)} /> : null}
    </div>
  );
}
