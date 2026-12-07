"use client";
import { ArrowDown, ArrowUp } from "lucide-react";
export function ReorderButtons({ label, onMoveUp, onMoveDown, moveUpDisabled, moveDownDisabled }: any) {
    return <div className="flex gap-1">
      <button type="button" className="section-reorder-button" aria-label={`Move ${label} up`} disabled={moveUpDisabled} onClick={onMoveUp}>
        <ArrowUp aria-hidden="true" size={16} />
      </button>
      <button type="button" className="section-reorder-button" aria-label={`Move ${label} down`} disabled={moveDownDisabled} onClick={onMoveDown}>
        <ArrowDown aria-hidden="true" size={16} />
      </button>
    </div>;
}
