"use client";
import { PROFESSION_COVERS } from "@/types/profession-cover";
import { ProfessionIllustration } from "./profession-illustrations";
export function ProfessionCoverPicker({ value, accentColor, onChange }: any) {
    return <div className="profession-cover-picker" role="group" aria-label="Profession illustration">
      {PROFESSION_COVERS.map((profession) => <button type="button" aria-pressed={value === profession.id} className={`profession-cover-picker-option${value === profession.id ? " is-selected" : ""}`} onClick={() => onChange(profession.id)} key={profession.id}>
        <span className="profession-cover-picker-art" aria-hidden="true">
          <ProfessionIllustration profession={profession.id} accentColor={accentColor} animated={false} compact />
        </span>
        <span>{profession.label}</span>
      </button>)}
    </div>;
}
