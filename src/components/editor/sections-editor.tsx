"use client";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { nanoid } from "nanoid";
import { GripVertical, Trash2, Plus, Check } from "lucide-react";
import { ReorderButtons } from "@/components/editor/reorder-buttons";
import { GAMING_ID_LIMIT, groupSectionsByProfileType, moveSectionEntry, moveSectionWithinGroup, PROFILE_SECTION_ICONS, SUGGESTED_GAMES, WEEK_DAYS, type GamingIdEntry, type ProfileSectionItem } from "@/types/profile-sections";
import { normalizeProfileIdentity, PROFILE_TYPE_LABELS } from "@/types/profile-identity";
import { hasProfileSectionContent } from "@/lib/profile-sections";
import { ProfileSectionIconView } from "@/components/profile/profile-section-navigation";
const iconLabels = {
    user: "Person",
    folder: "Projects",
    wrench: "Skills",
    briefcase: "Work",
    sparkles: "Highlights",
    building: "Business",
    "graduation-cap": "Education",
    award: "Certificate",
    trophy: "Achievement",
    quote: "Testimonial",
    "file-text": "Document",
    package: "Product",
    clock: "Hours",
    "map-pin": "Location",
    calendar: "Booking",
    mail: "Contact",
    star: "Star",
    heart: "Heart",
    globe: "Web",
    camera: "Camera",
    gamepad: "Gaming"
};
const dayLabels = { monday: "Monday", tuesday: "Tuesday", wednesday: "Wednesday", thursday: "Thursday", friday: "Friday", saturday: "Saturday", sunday: "Sunday" };
const requiredContentFields = new Set([
    "Display title",
    "Position",
    "Company",
    "Start month",
    "End month",
    "Opens",
    "Closes",
    "School or university",
    "Degree or program",
    "Title",
    "Name",
    "Testimonial",
    "Product name",
    "Link label",
    "https:// link",
    "Game name",
    "UID / Player ID"
]);
const contentExamples = {
    Position: "e.g. Store manager",
    Company: "e.g. Green Leaf Café",
    "Start month": "Choose the month you started",
    "End month": "Choose the month you finished",
    "School or university": "e.g. University of the Philippines",
    "Degree or program": "e.g. Bachelor of Science in Nursing",
    Title: "e.g. Won a local design award",
    Name: "e.g. Ana Santos",
    "Relationship or role": "e.g. Customer, team member, or teacher",
    Testimonial: "What did this person say about working with you?",
    "Product name": "e.g. Handmade soy candle",
    "Link label": "e.g. Shop online",
    "https:// link": "https://example.com",
    "External link (optional)": "https://example.com",
    "Product link (optional)": "https://example.com/product",
    "Map link (optional)": "https://maps.google.com/...",
    "Game name": "e.g. Mobile Legends: Bang Bang",
    "In-game username (optional)": "e.g. CaseyPlays",
    "UID / Player ID": "e.g. 123456789 (1234)"
};
function TextField({ label, value, onChange, maxLength = 160, type = "text", disabled = false, required = requiredContentFields.has(label), list, inputMode, autoComplete, spellCheck }: any) {
    return <label className="form-group">
      <span className="form-label">
        {label}
        {" "}
        <span className="field-requirement">{required ? "Required" : "Optional"}</span>
      </span>
      <input className="form-input text-[16px]" type={type} maxLength={maxLength} value={value} disabled={disabled} placeholder={contentExamples[label as keyof typeof contentExamples] ?? "Add details (optional)"} list={list} inputMode={inputMode} autoComplete={autoComplete} autoCapitalize={autoComplete === "off" ? "none" : undefined} autoCorrect={autoComplete === "off" ? "off" : undefined} spellCheck={spellCheck} onChange={(event) => onChange(event.target.value)} />
    </label>;
}
function TextAreaField({ label, value, onChange, maxLength = 1800, required = false }: any) {
    return <label className="form-group">
      <span className="form-label">
        {label}
        {" "}
        <span className="field-requirement">{required ? "Required" : "Optional"}</span>
      </span>
      <textarea className="form-input min-h-24 text-[16px]" maxLength={maxLength} value={value} placeholder="Add a few helpful details, or leave this blank." onChange={(event) => onChange(event.target.value)} />
    </label>;
}
function ContentGroup({ title, children, empty = false, emptyText = "Nothing added yet. Use the button below to add your first item." }: any) {
    return <section className="section-content-group" aria-label={title}>
      <h3 className="section-content-group-heading">{title}</h3>
      {empty ? <p className="editor-empty-note">{emptyText}</p> : null}
      <div className="section-content-group-body">{children}</div>
    </section>;
}
function EntryActions({ onRemove, onMoveUp, onMoveDown, moveUpDisabled = false, moveDownDisabled = false }: any) {
    return <div className="flex flex-wrap items-center gap-2">
      {onMoveUp && onMoveDown ? <ReorderButtons label="entry" onMoveUp={onMoveUp} onMoveDown={onMoveDown} moveUpDisabled={moveUpDisabled} moveDownDisabled={moveDownDisabled} /> : null}
      <button type="button" className="btn btn-quiet min-h-11 justify-self-start text-danger" onClick={onRemove}>
        <Trash2 aria-hidden="true" size={15} /> Delete this item
      </button>
    </div>;
}
function AddEntry({ label, disabled, onClick }: any) {
    return <button type="button" className="btn btn-outline min-h-11" disabled={disabled} onClick={onClick}>
      <Plus aria-hidden="true" size={16} />
      {label}
    </button>;
}
function GamingIdsContent({ entries, onChange }: { entries: GamingIdEntry[]; onChange: (entries: GamingIdEntry[]) => void }) {
    const update = (index: number, changes: Partial<GamingIdEntry>) => onChange(entries.map((entry, j) => j === index ? { ...entry, ...changes } : entry));
    return <ContentGroup title={`Your gaming accounts · ${entries.length}`} empty={!entries.length} emptyText="No gaming accounts yet. Add the games you play below.">
      <datalist id="gaming-id-game-suggestions">
        {SUGGESTED_GAMES.map((game) => <option value={game} key={game} />)}
      </datalist>
      {entries.map((item, i) => <div className="section-entry-fields" key={item.id}>
        <TextField label="Game name" maxLength={80} list="gaming-id-game-suggestions" autoComplete="off" value={item.game} onChange={(game: string) => update(i, { game })} />
        <TextField label="In-game username (optional)" required={false} maxLength={64} autoComplete="off" spellCheck={false} value={item.username} onChange={(username: string) => update(i, { username })} />
        <TextField label="UID / Player ID" maxLength={64} autoComplete="off" spellCheck={false} value={item.uid} onChange={(uid: string) => update(i, { uid })} />
        <EntryActions
          onRemove={() => onChange(entries.filter((_, j) => j !== i))}
          onMoveUp={() => onChange(moveSectionEntry(entries, i, -1))}
          onMoveDown={() => onChange(moveSectionEntry(entries, i, 1))}
          moveUpDisabled={i === 0}
          moveDownDisabled={i === entries.length - 1}
        />
      </div>)}
      <AddEntry label="Add gaming account" disabled={entries.length >= GAMING_ID_LIMIT} onClick={() => onChange([...entries, { id: `game-${nanoid()}`, game: "", username: "", uid: "" }])} />
    </ContentGroup>;
}
export function SectionsEditor({ config, content, onConfigChange, onContentChange, mode = "configuration", selectedContentId, draft, visibleCount = 0, renderInlineEditor }: any) {
    const ordered = useMemo(() => [
            ...config.sections
        ].sort((a, b) => a.order - b.order), [
        config.sections
    ]);
    // The list is split by the profile type chosen in Profile: the sections for
    // that type come first, the rest stay folded under "Other sections". This
    // only groups the owner's list; the saved order and the public card are
    // never changed by it.
    const profileTypes = normalizeProfileIdentity(draft?.identity).profileTypes;
    const groups = groupSectionsByProfileType(ordered, profileTypes);
    const [showOtherSections, setShowOtherSections] = useState(() => Boolean(selectedContentId && groups.other.some((section) => section.id === selectedContentId)));
    const [editingSectionId, setEditingSectionId] = useState(selectedContentId ?? null);
    const expandedEditorRef = useRef<any>(null);
    useEffect(() => {
        if (!editingSectionId || !expandedEditorRef.current) return;
        const frame = window.requestAnimationFrame(() => {
            const bounds = expandedEditorRef.current?.getBoundingClientRect();
            if (bounds && (bounds.top < 16 || bounds.bottom > window.innerHeight - 24)) expandedEditorRef.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "nearest" });
        });
        return () => window.cancelAnimationFrame(frame);
    }, [
        editingSectionId
    ]);
    function updateSection(id: any, updates: any) {
        onConfigChange({ ...config, sections: config.sections.map((section: any) => section.id === id ? { ...section, ...updates } : section) });
    }
    const shownGroups = showOtherSections ? [groups.forType, groups.other] : [groups.forType];
    const rowRefs = useRef(new Map<string, HTMLLIElement>());
    const dragRef = useRef<{ id: string; pointerId: number; lastY: number } | null>(null);
    const [draggingId, setDraggingId] = useState<string | null>(null);
    const latest = useRef({ ordered, shownGroups, config, onConfigChange });
    useEffect(() => {
        latest.current = { ordered, shownGroups, config, onConfigChange };
    });
    /*
     * Moves a section within its own group of rows (sections for this profile
     * type, or other sections). Each group keeps the saved order, so swapping
     * two rows of a group swaps only their slots and every other section,
     * shown or folded, stays where it was.
     */
    function moveVisibleSection(id: string, direction: number) {
        const { ordered: all, shownGroups: shown, onConfigChange: change } = latest.current;
        const visible = shown.find((group) => group.some((section) => section.id === id)) ?? [];
        const next = moveSectionWithinGroup(all, visible, id, direction);
        if (!next) return false;
        change({ version: 1, sections: next });
        return true;
    }
    useEffect(() => {
        if (!draggingId) return;
        let frame = 0;
        function reorderToPointer(clientY: number) {
            const drag = dragRef.current;
            if (!drag) return;
            const visible = latest.current.shownGroups.find((group) => group.some((section) => section.id === drag.id)) ?? [];
            const index = visible.findIndex((section) => section.id === drag.id);
            const previous = visible[index - 1] && rowRefs.current.get(visible[index - 1].id)?.getBoundingClientRect();
            const next = visible[index + 1] && rowRefs.current.get(visible[index + 1].id)?.getBoundingClientRect();
            if (previous && clientY < previous.top + previous.height / 2) moveVisibleSection(drag.id, -1);
            else if (next && clientY > next.top + next.height / 2) moveVisibleSection(drag.id, 1);
        }
        function autoScroll() {
            const drag = dragRef.current;
            if (!drag) return;
            const edge = 72;
            const y = drag.lastY;
            const delta = y < edge ? -Math.ceil((edge - y) / 6) : y > window.innerHeight - edge ? Math.ceil((y - (window.innerHeight - edge)) / 6) : 0;
            if (delta) {
                window.scrollBy(0, delta);
                reorderToPointer(y);
            }
            frame = window.requestAnimationFrame(autoScroll);
        }
        function onMove(event: PointerEvent) {
            const drag = dragRef.current;
            if (!drag || event.pointerId !== drag.pointerId) return;
            event.preventDefault();
            drag.lastY = event.clientY;
            reorderToPointer(event.clientY);
        }
        function onEnd(event: PointerEvent) {
            if (dragRef.current && event.pointerId !== dragRef.current.pointerId) return;
            dragRef.current = null;
            setDraggingId(null);
        }
        function blockTouchScroll(event: TouchEvent) {
            if (dragRef.current) event.preventDefault();
        }
        window.addEventListener("pointermove", onMove, { passive: false });
        window.addEventListener("pointerup", onEnd);
        window.addEventListener("pointercancel", onEnd);
        window.addEventListener("touchmove", blockTouchScroll, { passive: false });
        frame = window.requestAnimationFrame(autoScroll);
        return () => {
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onEnd);
            window.removeEventListener("pointercancel", onEnd);
            window.removeEventListener("touchmove", blockTouchScroll);
            window.cancelAnimationFrame(frame);
        };
    }, [draggingId]);
    function startDrag(event: ReactPointerEvent<HTMLButtonElement>, id: string) {
        if (event.pointerType === "mouse" && event.button !== 0) return;
        event.preventDefault();
        dragRef.current = { id, pointerId: event.pointerId, lastY: event.clientY };
        setDraggingId(id);
    }
    function handleKeyboardMove(event: ReactKeyboardEvent<HTMLButtonElement>, id: string) {
        const direction = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
        if (!direction) return;
        event.preventDefault();
        const target = event.currentTarget;
        if (moveVisibleSection(id, direction)) window.requestAnimationFrame(() => target.focus());
    }
    function addCustomSection() {
        if (config.sections.filter((section: any) => section.type === "custom").length >= 12) return;
        const id = `custom-${nanoid()}`;
        const item = { id, type: "custom", title: "Custom Section", icon: "star", enabled: true, order: ordered.length };
        onConfigChange({ version: 1, sections: [...ordered, item] });
        onContentChange({ ...content, customSections: [...content.customSections, { id, text: "", links: [] }] });
        setEditingSectionId(id);
    }
    function deleteCustomSection(id: any) {
        if (!window.confirm("Delete this custom section and its saved text and links?")) return;
        const next = ordered.filter((section) => section.id !== id).map((section, order) => ({ ...section, order }));
        onConfigChange({ version: 1, sections: next });
        onContentChange({ ...content, customSections: content.customSections.filter((section: any) => section.id !== id) });
    }
    function renderSectionRow(section: ProfileSectionItem, inOtherGroup: boolean) {
        const hasContent = draft ? hasProfileSectionContent(draft, section.type, section.id, { gallery: Boolean(draft.gallery.some((album: any) => album.photos.length)) }) : false;
        const status = !hasContent ? "No content yet" : section.enabled ? inOtherGroup ? "Still visible to visitors" : "Visible to visitors" : "Hidden";
        const isEditing = editingSectionId === section.id;
        return <li className={`section-config-row${section.enabled ? " is-enabled" : " is-disabled"}${draggingId === section.id ? " is-dragging" : ""}`} key={section.id} ref={(node) => { if (node) rowRefs.current.set(section.id, node); else rowRefs.current.delete(section.id); }}>
            <div className="section-config-main">
              <div className="section-reorder-controls">
                <button type="button" className="section-drag-handle" aria-label={`Reorder ${section.title}. Drag, or use the up and down arrow keys.`} aria-pressed={draggingId === section.id} onPointerDown={(event) => startDrag(event, section.id)} onKeyDown={(event) => handleKeyboardMove(event, section.id)} onContextMenu={(event) => event.preventDefault()}>
                  <GripVertical aria-hidden="true" size={18} />
                </button>
              </div>
              <span className="section-config-icon">
                <ProfileSectionIconView icon={section.icon} size={18} />
              </span>
              <div className="section-config-copy">
                <span className="section-config-title" title={section.title}>{section.title}</span>
                <span className={`section-visibility-status${section.enabled && hasContent ? " is-visible" : ""}`}>
                  {status}
                </span>
              </div>
              <label className="section-visibility-toggle">
                <input aria-label={`${section.enabled ? "Turn off" : "Turn on"} ${section.title}`} type="checkbox" checked={section.enabled} onChange={(event) => updateSection(section.id, { enabled: event.target.checked })} />
                <span className="section-toggle-track" aria-hidden="true" />
                <span className="section-toggle-label" aria-hidden="true">
                  {section.enabled ? "ON" : "OFF"}
                </span>
                <span className="sr-only">{section.enabled ? "On" : "Off"}</span>
              </label>
              <button type="button" className="section-edit-button" aria-label={`${isEditing ? "Close" : "Edit"} ${section.title}`} aria-expanded={isEditing} onClick={() => setEditingSectionId(isEditing ? null : section.id)}>
                {isEditing ? "Close" : "Edit"}
              </button>
            </div>
            {isEditing ? <div className="section-inline-editor" ref={expandedEditorRef}>
              <h3 className="section-inline-editor-heading">
                Edit {section.title}
              </h3>
              {section.type === "custom" ? <div className="section-config-fields">
                <TextField label="Display title" value={section.title} maxLength={80} onChange={(title: any) => updateSection(section.id, { title })} />
                <label className="form-group">
                  <span className="form-label">Icon</span>
                  <select className="form-input text-[16px]" value={section.icon} onChange={(event) => updateSection(section.id, { icon: event.target.value })}>
                    {PROFILE_SECTION_ICONS.map((icon) => <option value={icon} key={icon}>{iconLabels[icon]}</option>)}
                  </select>
                </label>
                <button type="button" className="btn btn-quiet min-h-11 justify-self-start text-danger" onClick={() => deleteCustomSection(section.id)}>
                  <Trash2 aria-hidden="true" size={15} /> Delete custom section
                </button>
              </div> : null}
              {renderInlineEditor?.(section)}
              <button type="button" className="btn btn-primary section-inline-editor-done justify-self-end" onClick={() => setEditingSectionId(null)}>
                <Check aria-hidden="true" size={15} /> Done
              </button>
            </div> : null}
          </li>;
    }
    const otherStillVisible = draft ? groups.other.filter((section) => section.enabled && hasProfileSectionContent(draft, section.type, section.id, { gallery: Boolean(draft.gallery.some((album: any) => album.photos.length)) })).length : 0;
    const typeLabel = profileTypes.map((type) => PROFILE_TYPE_LABELS[type]).join(" + ");
    return <div className="sections-editor" aria-label="Sections and navigation editor">
      {mode === "configuration" ? <section aria-label="Sections and navigation">
        <div className="sections-editor-toolbar">
          <h2 className="sections-editor-count">Sections for {typeLabel}</h2>
          <span className="sections-editor-visible-count">
            {visibleCount}
            {" visible"}
          </span>
        </div>
        <ol className={`section-config-list${draggingId ? " is-sorting" : ""}`}>
          {groups.forType.map((section) => renderSectionRow(section, false))}
        </ol>
        <p className="sections-type-note">Turn profile types on or off in Profile. Turning one off never deletes anything.</p>
        {groups.other.length ? <div className="sections-other-group">
          <button type="button" className="sections-expand-button" aria-expanded={showOtherSections} aria-controls="sections-other-list" onClick={() => setShowOtherSections(!showOtherSections)}>
            {showOtherSections ? "Hide other sections" : `Other sections · ${groups.other.length}`}
            {!showOtherSections && otherStillVisible ? ` (${otherStillVisible} still on your card)` : ""}
          </button>
          {showOtherSections ? <>
            <p className="sections-type-note">Not usually used for {typeLabel}. Any section here that is ON still shows on your card, under More in its menu.</p>
            <ol id="sections-other-list" className={`section-config-list${draggingId ? " is-sorting" : ""}`} aria-label="Other sections">
              {groups.other.map((section) => renderSectionRow(section, true))}
            </ol>
          </> : null}
        </div> : null}
        <div className="sections-editor-footer">
          <button type="button" className="btn btn-outline min-h-11" disabled={config.sections.filter((section: any) => section.type === "custom").length >= 12} onClick={addCustomSection} >
            <Plus aria-hidden="true" size={15} /> Add Custom Section
          </button>
        </div>
      </section> : null}
      {mode === "content" ? <section className="section-content-editors" aria-label="Section content">
        {selectedContentId === "experience" ? <ContentGroup title={`Your entries · ${content.experience.length}`} empty={!content.experience.length}>
          {content.experience.map((item: any, i: any) => <div className="section-entry-fields" key={item.id}>
            <TextField label="Position" value={item.position} onChange={(v: any) => onContentChange({ ...content, experience: content.experience.map((entry: any, j: any) => j === i ? { ...entry, position: v } : entry) })} />
            <TextField label="Company" value={item.company} onChange={(v: any) => onContentChange({ ...content, experience: content.experience.map((entry: any, j: any) => j === i ? { ...entry, company: v } : entry) })} />
            <TextField label="Start month" type="month" value={item.startDate} onChange={(v: any) => onContentChange({ ...content, experience: content.experience.map((entry: any, j: any) => j === i ? { ...entry, startDate: v } : entry) })} />
            <TextField label="End month" required={!item.current} type="month" disabled={item.current} value={item.endDate ?? ""} onChange={(v: any) => onContentChange({ ...content, experience: content.experience.map((entry: any, j: any) => j === i ? { ...entry, endDate: v || null } : entry) })} />
            <label className="section-inline-check">
              <input type="checkbox" checked={item.current} onChange={(event) => onContentChange({ ...content, experience: content.experience.map((entry: any, j: any) => j === i ? { ...entry, current: event.target.checked, endDate: event.target.checked ? null : entry.endDate } : entry) })} /> Current position
            </label>
            <TextAreaField label="Description" value={item.description} onChange={(v: any) => onContentChange({ ...content, experience: content.experience.map((entry: any, j: any) => j === i ? { ...entry, description: v } : entry) })} />
            <EntryActions
              onRemove={() => onContentChange({ ...content, experience: content.experience.filter((_: any, j: any) => j !== i) })}
              onMoveUp={() => onContentChange({ ...content, experience: moveSectionEntry(content.experience, i, -1) })}
              onMoveDown={() => onContentChange({ ...content, experience: moveSectionEntry(content.experience, i, 1) })}
              moveUpDisabled={i === 0}
              moveDownDisabled={i === content.experience.length - 1}
            />
          </div>)}
          <AddEntry label="Add experience" disabled={content.experience.length >= 20} onClick={() => onContentChange({ ...content, experience: [ ...content.experience, { id: `exp-${nanoid()}`, position: "", company: "", startDate: "", endDate: null, current: false, description: "" } ] })} />
        </ContentGroup> : null}
        {selectedContentId === "education" ? <ContentGroup title={`Your entries · ${content.education.length}`} empty={!content.education.length}>
          {content.education.map((item: any, i: any) => <div className="section-entry-fields" key={item.id}>
            <TextField label="School or university" value={item.school} onChange={(v: any) => onContentChange({ ...content, education: content.education.map((entry: any, j: any) => j === i ? { ...entry, school: v } : entry) })} />
            <TextField label="Degree or program" value={item.program} onChange={(v: any) => onContentChange({ ...content, education: content.education.map((entry: any, j: any) => j === i ? { ...entry, program: v } : entry) })} />
            <TextField label="Start month" type="month" value={item.startDate} onChange={(v: any) => onContentChange({ ...content, education: content.education.map((entry: any, j: any) => j === i ? { ...entry, startDate: v } : entry) })} />
            <TextField label="End month" required={false} type="month" value={item.endDate ?? ""} onChange={(v: any) => onContentChange({ ...content, education: content.education.map((entry: any, j: any) => j === i ? { ...entry, endDate: v || null } : entry) })} />
            <TextAreaField label="Description" value={item.description} onChange={(v: any) => onContentChange({ ...content, education: content.education.map((entry: any, j: any) => j === i ? { ...entry, description: v } : entry) })} />
            <EntryActions
              onRemove={() => onContentChange({ ...content, education: content.education.filter((_: any, j: any) => j !== i) })}
              onMoveUp={() => onContentChange({ ...content, education: moveSectionEntry(content.education, i, -1) })}
              onMoveDown={() => onContentChange({ ...content, education: moveSectionEntry(content.education, i, 1) })}
              moveUpDisabled={i === 0}
              moveDownDisabled={i === content.education.length - 1}
            />
          </div>)}
          <AddEntry label="Add education" disabled={content.education.length >= 20} onClick={() => onContentChange({ ...content, education: [ ...content.education, { id: `edu-${nanoid()}`, school: "", program: "", startDate: "", endDate: null, description: "" } ] })} />
        </ContentGroup> : null}
        {selectedContentId === "highlights" ? <ContentGroup title={`Your entries · ${content.highlights.length}`} empty={!content.highlights.length}>
          {content.highlights.map((item: any, i: any) => <div className="section-entry-fields" key={item.id}>
            <TextField label="Title" value={item.title} onChange={(v: any) => onContentChange({ ...content, highlights: content.highlights.map((entry: any, j: any) => j === i ? { ...entry, title: v } : entry) })} />
            <TextField label="External link (optional)" maxLength={2048} value={item.url ?? ""} onChange={(v: any) => onContentChange({ ...content, highlights: content.highlights.map((entry: any, j: any) => j === i ? { ...entry, url: v } : entry) })} />
            <TextAreaField label="Description" value={item.description} onChange={(v: any) => onContentChange({ ...content, highlights: content.highlights.map((entry: any, j: any) => j === i ? { ...entry, description: v } : entry) })} />
            <EntryActions
              onRemove={() => onContentChange({ ...content, highlights: content.highlights.filter((_: any, j: any) => j !== i) })}
              onMoveUp={() => onContentChange({ ...content, highlights: moveSectionEntry(content.highlights, i, -1) })}
              onMoveDown={() => onContentChange({ ...content, highlights: moveSectionEntry(content.highlights, i, 1) })}
              moveUpDisabled={i === 0}
              moveDownDisabled={i === content.highlights.length - 1}
            />
          </div>)}
          <AddEntry label="Add highlight" disabled={content.highlights.length >= 20} onClick={() => onContentChange({ ...content, highlights: [ ...content.highlights, { id: `high-${nanoid()}`, title: "", description: "" } ] })} />
        </ContentGroup> : null}
        {selectedContentId === "achievements" ? <ContentGroup title={`Your entries · ${content.achievements.length}`} empty={!content.achievements.length}>
          {content.achievements.map((item: any, i: any) => <div className="section-entry-fields" key={item.id}>
            <TextField label="Title" value={item.title} onChange={(v: any) => onContentChange({ ...content, achievements: content.achievements.map((entry: any, j: any) => j === i ? { ...entry, title: v } : entry) })} />
            <TextField label="Date (optional)" type="date" value={item.date ?? ""} onChange={(v: any) => onContentChange({ ...content, achievements: content.achievements.map((entry: any, j: any) => j === i ? { ...entry, date: v } : entry) })} />
            <TextField label="External link (optional)" maxLength={2048} value={item.url ?? ""} onChange={(v: any) => onContentChange({ ...content, achievements: content.achievements.map((entry: any, j: any) => j === i ? { ...entry, url: v } : entry) })} />
            <TextAreaField label="Description" value={item.description} onChange={(v: any) => onContentChange({ ...content, achievements: content.achievements.map((entry: any, j: any) => j === i ? { ...entry, description: v } : entry) })} />
            <EntryActions
              onRemove={() => onContentChange({ ...content, achievements: content.achievements.filter((_: any, j: any) => j !== i) })}
              onMoveUp={() => onContentChange({ ...content, achievements: moveSectionEntry(content.achievements, i, -1) })}
              onMoveDown={() => onContentChange({ ...content, achievements: moveSectionEntry(content.achievements, i, 1) })}
              moveUpDisabled={i === 0}
              moveDownDisabled={i === content.achievements.length - 1}
            />
          </div>)}
          <AddEntry label="Add achievement" disabled={content.achievements.length >= 20} onClick={() => onContentChange({ ...content, achievements: [ ...content.achievements, { id: `ach-${nanoid()}`, title: "", description: "" } ] })} />
        </ContentGroup> : null}
        {selectedContentId === "testimonials" ? <ContentGroup title={`Your entries · ${content.testimonials.length}`} empty={!content.testimonials.length}>
          {content.testimonials.map((item: any, i: any) => <div className="section-entry-fields" key={item.id}>
            <TextField label="Name" value={item.name} onChange={(v: any) => onContentChange({ ...content, testimonials: content.testimonials.map((entry: any, j: any) => j === i ? { ...entry, name: v } : entry) })} />
            <TextField label="Relationship or role" maxLength={120} value={item.relationship} onChange={(v: any) => onContentChange({ ...content, testimonials: content.testimonials.map((entry: any, j: any) => j === i ? { ...entry, relationship: v } : entry) })} />
            <TextAreaField label="Testimonial" required value={item.text} onChange={(v: any) => onContentChange({ ...content, testimonials: content.testimonials.map((entry: any, j: any) => j === i ? { ...entry, text: v } : entry) })} />
            <EntryActions
              onRemove={() => onContentChange({ ...content, testimonials: content.testimonials.filter((_: any, j: any) => j !== i) })}
              onMoveUp={() => onContentChange({ ...content, testimonials: moveSectionEntry(content.testimonials, i, -1) })}
              onMoveDown={() => onContentChange({ ...content, testimonials: moveSectionEntry(content.testimonials, i, 1) })}
              moveUpDisabled={i === 0}
              moveDownDisabled={i === content.testimonials.length - 1}
            />
          </div>)}
          <AddEntry label="Add testimonial" disabled={content.testimonials.length >= 20} onClick={() => onContentChange({ ...content, testimonials: [ ...content.testimonials, { id: `test-${nanoid()}`, name: "", relationship: "", text: "" } ] })} />
        </ContentGroup> : null}
        {selectedContentId === "products" ? <ContentGroup title={`Your entries · ${content.products.length}`} empty={!content.products.length}>
          {content.products.map((item: any, i: any) => <div className="section-entry-fields" key={item.id}>
            <TextField label="Product name" value={item.name} onChange={(v: any) => onContentChange({ ...content, products: content.products.map((entry: any, j: any) => j === i ? { ...entry, name: v } : entry) })} />
            <TextField label="Price (optional)" maxLength={80} value={item.price ?? ""} onChange={(v: any) => onContentChange({ ...content, products: content.products.map((entry: any, j: any) => j === i ? { ...entry, price: v } : entry) })} />
            <TextField label="Product link (optional)" maxLength={2048} value={item.url ?? ""} onChange={(v: any) => onContentChange({ ...content, products: content.products.map((entry: any, j: any) => j === i ? { ...entry, url: v } : entry) })} />
            <TextAreaField label="Description" value={item.description} onChange={(v: any) => onContentChange({ ...content, products: content.products.map((entry: any, j: any) => j === i ? { ...entry, description: v } : entry) })} />
            <EntryActions
              onRemove={() => onContentChange({ ...content, products: content.products.filter((_: any, j: any) => j !== i) })}
              onMoveUp={() => onContentChange({ ...content, products: moveSectionEntry(content.products, i, -1) })}
              onMoveDown={() => onContentChange({ ...content, products: moveSectionEntry(content.products, i, 1) })}
              moveUpDisabled={i === 0}
              moveDownDisabled={i === content.products.length - 1}
            />
          </div>)}
          <AddEntry label="Add product" disabled={content.products.length >= 30} onClick={() => onContentChange({ ...content, products: [ ...content.products, { id: `product-${nanoid()}`, name: "", description: "" } ] })} />
        </ContentGroup> : null}
        {selectedContentId === "business-hours" ? <ContentGroup title={`Your days · ${content.businessHours.length}`} empty={!content.businessHours.length} emptyText="No days added yet. Choose a day below.">
          {content.businessHours.map((entry: any, i: any) => <div className="business-hours-editor-row" key={entry.day}>
            <strong>{dayLabels[entry.day as keyof typeof dayLabels]}</strong>
            <label className="section-inline-check">
              <input type="checkbox" checked={entry.closed} onChange={(event) => onContentChange({ ...content, businessHours: content.businessHours.map((day: any, j: any) => j === i ? { ...day, closed: event.target.checked, opens: event.target.checked ? null : "09:00", closes: event.target.checked ? null : "17:00" } : day) })} /> Closed
            </label>
            {!entry.closed && <>
              <TextField label="Opens" type="time" value={entry.opens ?? "09:00"} onChange={(v: any) => onContentChange({ ...content, businessHours: content.businessHours.map((day: any, j: any) => j === i ? { ...day, opens: v } : day) })} />
              <TextField label="Closes" type="time" value={entry.closes ?? "17:00"} onChange={(v: any) => onContentChange({ ...content, businessHours: content.businessHours.map((day: any, j: any) => j === i ? { ...day, closes: v } : day) })} />
            </>}
            <EntryActions
              onRemove={() => onContentChange({ ...content, businessHours: content.businessHours.filter((_: any, j: any) => j !== i) })}
              onMoveUp={() => onContentChange({ ...content, businessHours: moveSectionEntry(content.businessHours, i, -1) })}
              onMoveDown={() => onContentChange({ ...content, businessHours: moveSectionEntry(content.businessHours, i, 1) })}
              moveUpDisabled={i === 0}
              moveDownDisabled={i === content.businessHours.length - 1}
            />
          </div>)}
          <label className="form-group">
            <span className="form-label">Add day</span>
            <select className="form-input text-[16px]" value="" onChange={(event) => { if (event.target.value) onContentChange({ ...content, businessHours: [...content.businessHours, { day: event.target.value, closed: false, opens: "09:00", closes: "17:00" }] }); }}>
              <option value="">Choose a day</option>
              {WEEK_DAYS.filter((day) => !content.businessHours.some((entry: any) => entry.day === day)).map((day) => <option value={day} key={day}>{dayLabels[day]}</option>)}
            </select>
          </label>
        </ContentGroup> : null}
        {selectedContentId === "location" ? <ContentGroup title="Your location" empty={!content.location?.address && !content.location?.mapUrl} emptyText="No location added yet. Add an address or map link below.">
          <TextAreaField label="Display address (optional with a map link)" maxLength={500} value={content.location?.address ?? ""} onChange={(address: any) => onContentChange({ ...content, location: address || content.location?.mapUrl ? { address, mapUrl: content.location?.mapUrl } : null })} />
          <TextField label="Map link (optional)" maxLength={2048} value={content.location?.mapUrl ?? ""} onChange={(mapUrl: any) => onContentChange({ ...content, location: content.location?.address || mapUrl ? { address: content.location?.address ?? "", mapUrl } : null })} />
        </ContentGroup> : null}
        {selectedContentId === "gaming-ids" ? <GamingIdsContent entries={content.gamingIds ?? []} onChange={(gamingIds: GamingIdEntry[]) => onContentChange({ ...content, gamingIds })} /> : null}
        {config.sections.filter((section: any) => section.type === "custom" && section.id === selectedContentId).map((section: any) => {
                        const custom = content.customSections.find((item: any) => item.id === section.id);
                        if (!custom) return null;
                        return <ContentGroup title="Your details" empty={!custom.text.trim() && !custom.links.length} emptyText="Nothing added yet. Add a note or link below." key={section.id}>
          <TextAreaField label="Plain-text content" maxLength={4000} value={custom.text} onChange={(text: any) => onContentChange({ ...content, customSections: content.customSections.map((item: any) => item.id === section.id ? { ...item, text } : item) })} />
          {custom.links.map((link: any, i: any) => <div className="section-entry-fields" key={`${section.id}-link-${i}`}>
            <TextField label="Link label" maxLength={80} value={link.label} onChange={(label: any) => onContentChange({ ...content, customSections: content.customSections.map((item: any) => item.id === section.id ? { ...item, links: item.links.map((entry: any, j: any) => j === i ? { ...entry, label } : entry) } : item) })} />
            <TextField
              label="https:// link"
              maxLength={2048}
              value={link.url}
              onChange={(url: any) => onContentChange({ ...content, customSections: content.customSections.map((item: any) => item.id === section.id ? { ...item, links: item.links.map((entry: any, j: any) => j === i ? { ...entry, url } : entry) } : item) })}
            />
            <EntryActions
              onRemove={() => onContentChange({ ...content, customSections: content.customSections.map((item: any) => item.id === section.id ? { ...item, links: item.links.filter((_: any, j: any) => j !== i) } : item) })}
              onMoveUp={() => onContentChange({ ...content, customSections: content.customSections.map((item: any) => item.id === section.id ? { ...item, links: moveSectionEntry(item.links, i, -1) } : item) })}
              onMoveDown={() => onContentChange({ ...content, customSections: content.customSections.map((item: any) => item.id === section.id ? { ...item, links: moveSectionEntry(item.links, i, 1) } : item) })}
              moveUpDisabled={i === 0}
              moveDownDisabled={i === custom.links.length - 1}
            />
          </div>)}
          <AddEntry label="Add link" disabled={custom.links.length >= 8} onClick={() => onContentChange({ ...content, customSections: content.customSections.map((item: any) => item.id === section.id ? { ...item, links: [...item.links, { label: "", url: "" }] } : item) })} />
        </ContentGroup>;
                    })}
      </section> : null}
    </div>;
}
