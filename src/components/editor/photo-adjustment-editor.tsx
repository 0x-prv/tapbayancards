"use client";
import { Check, RotateCcw } from "lucide-react";
import { useRef, useState } from "react";
import { ProfilePhotoImage } from "@/components/profile/profile-photo";
import { adjustImagePositionFromDrag, clampImageAdjustmentToFrame, DEFAULT_IMAGE_ADJUSTMENT, normalizeImageAdjustment } from "@/types/image-adjustment";
export function PhotoAdjustmentEditor({ label, source, value, shape = "project", softFade = false, onChange, onClose }: any) {
    const adjustment = normalizeImageAdjustment(value);
    const [dragging, setDragging] = useState(false);
    const imageRef = useRef<any>(null);
    const dragRef = useRef<any>(null);
    function startDrag(event: any) {
        if (event.pointerType === "mouse" && event.button !== 0) return;
        const rect = event.currentTarget.getBoundingClientRect();
        const image = imageRef.current;
        if (!image?.naturalWidth || !image.naturalHeight) return;
        const baseScale = Math.max(rect.width / image.naturalWidth, rect.height / image.naturalHeight);
        const renderedWidth = image.naturalWidth * baseScale;
        const renderedHeight = image.naturalHeight * baseScale;
        dragRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, width: rect.width, height: rect.height, overflowX: Math.max(0, renderedWidth - rect.width), overflowY: Math.max(0, renderedHeight - rect.height), initial: adjustment };
        event.currentTarget.setPointerCapture(event.pointerId);
        setDragging(true);
    }
    function moveDrag(event: any) {
        const drag = dragRef.current;
        if (!drag || drag.pointerId !== event.pointerId) return;
        const moved = adjustImagePositionFromDrag({ initial: drag.initial, deltaX: event.clientX - drag.x, deltaY: event.clientY - drag.y, frameWidth: drag.width, frameHeight: drag.height, overflowX: drag.overflowX, overflowY: drag.overflowY });
        const image = imageRef.current;
        onChange(image ? clampImageAdjustmentToFrame(moved, image.naturalWidth, image.naturalHeight, drag.width, drag.height) : moved);
    }
    function stopDrag(event: any) {
        if (dragRef.current?.pointerId !== event.pointerId) return;
        dragRef.current = null;
        setDragging(false);
    }
    function handleFrameKeyDown(event: any) {
        const step = event.shiftKey ? 10 : 2;
        const changes = event.key === "ArrowLeft" ? { x: adjustment.x + step } : event.key === "ArrowRight" ? { x: adjustment.x - step } : event.key === "ArrowUp" ? { y: adjustment.y + step } : event.key === "ArrowDown" ? { y: adjustment.y - step } : null;
        if (!changes) return;
        event.preventDefault();
        const image = imageRef.current;
        const moved = normalizeImageAdjustment({ ...adjustment, ...changes });
        onChange(image ? clampImageAdjustmentToFrame(moved, image.naturalWidth, image.naturalHeight, event.currentTarget.clientWidth, event.currentTarget.clientHeight) : moved);
    }
    return <section className="photo-adjustment-editor" aria-label={`${label} crop adjustment`}>
      <div className="photo-adjustment-heading">
        <h4>{label}</h4>
        <button type="button" className="btn btn-outline min-h-11 px-3" onClick={() => onChange({ ...DEFAULT_IMAGE_ADJUSTMENT })}>
          <RotateCcw aria-hidden="true" size={15} />
          <span>Reset</span>
        </button>
      </div>
      <p className="photo-adjustment-instruction">Drag to reposition.</p>
      <div
        className={`photo-adjustment-frame photo-adjustment-frame--${shape}${softFade ? " photo-adjustment-frame--soft-fade" : ""}${dragging ? " is-dragging" : ""}`}
        tabIndex={0}
        role="group"
        aria-label={`Drag ${label.toLowerCase()} to reposition. Use arrow keys to adjust position.`}
        onKeyDown={handleFrameKeyDown}
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={stopDrag}
        onPointerCancel={stopDrag}
      >
        <ProfilePhotoImage src={source} adjustment={adjustment} imageRef={imageRef} />
        <span className="photo-adjustment-preview-label" aria-hidden="true">Public crop preview</span>
      </div>
      <label className="photo-adjustment-zoom">
        <span>Zoom</span>
        <input
          type="range"
          min="1"
          max="2.5"
          step="0.01"
          value={adjustment.zoom}
          aria-label={`${label} zoom`}
          onChange={(event) => {
                            const next = normalizeImageAdjustment({ ...adjustment, zoom: Number(event.target.value) });
                            const image = imageRef.current;
                            onChange(image ? clampImageAdjustmentToFrame(next, image.naturalWidth, image.naturalHeight, image.parentElement?.clientWidth ?? 0, image.parentElement?.clientHeight ?? 0) : next);
                        }}
        />
        <output>
          {Math.round(adjustment.zoom * 100)}
          %
        </output>
      </label>
      {onClose ? <button type="button" className="btn btn-primary photo-adjustment-done" onClick={onClose}>
        <Check aria-hidden="true" size={15} /> Done
      </button> : null}
    </section>;
}
