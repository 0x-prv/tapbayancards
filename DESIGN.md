# Tapbayan Cards design system

Status: Phase 2 Stage D premium visual system, owner editor, portfolio system, and NFC/theme polish

Tapbayan Cards is a premium, mobile-first NFC identity product. Its visual
language should feel considered and useful at the exact moment someone is
sharing a card: emerald confidence, a restrained gold signal, readable
information, and enough quiet space for a person's identity to lead.

## Direction

The foundation is a premium emerald-and-cream identity system. Forest green
communicates trust and permanence; a measured gold signal identifies Tapbayan
actions and ownership; cream keeps the canvas warm. Public portfolio pages use
typographic hierarchy, open space, and thin dividers, reserving raised surfaces
for controls that need them.

The system intentionally rejects generic SaaS decoration: no gradient text,
decorative blur, default glassmorphism, oversized pills, arbitrary shadows, or
icon tiles used as filler. Industry backgrounds remain standalone visual
assets. They provide atmosphere behind the profile and must not determine the
layout of profile copy, contact actions, or editor controls.

## Semantic tokens

The source of truth is `src/app/globals.css`.

### Color roles

| Role | Token | Value | Use |
| --- | --- | --- | --- |
| Page background | `--background` | `#faf8f2` | Public, owner, and admin page canvas |
| Primary text | `--text-primary` | `#202823` | Headings, labels, important data |
| Secondary text | `--text-secondary` | `#46564d` | Supporting copy and metadata |
| Muted text | `--text-muted` | `#6f7c73` | Tertiary labels only; never for essential instructions |
| Surface | `--surface` | `#ffffff` | Forms and raised content |
| Muted surface | `--surface-muted` | `#f0f2ec` | Inset regions and quiet controls |
| Inverse surface | `--surface-inverse` | `#0b3b2e` | Emerald hero and high-emphasis regions |
| Brand | `--brand-primary` | `#0b3b2e` | Primary actions and active states |
| Brand hover | `--brand-primary-hover` | `#0f5d44` | Hover and pressed-adjacent state |
| Brand soft | `--brand-primary-soft` | `#e5f0ea` | Selected/soft brand background |
| Gold | `--gold` | `#d4af37` | Accent, ownership, and premium signal |
| Border | `--border` | `#dce3dc` | Default separation |
| Strong border | `--border-strong` | `#b9c8bd` | Inputs and meaningful boundaries |
| Danger | `--danger` | `#b4233c` | Errors and destructive actions |
| Success | `--success` | `#0f5d44` | Confirmed state |
| Warning | `--warning` | `#7a5a00` | Recoverable caution |
| Focus | `--focus` | `#d4af37` | Keyboard focus ring |

Functional color must always be paired with text, iconography, or state
semantics. It must never be the only signal.

## Typography

- Body: `--font-body-family`, Inter / Segoe UI / system sans.
- Display: `--font-display-family`, Montserrat / Inter / Segoe UI / system sans.
- Data/code: `--font-mono-family` for URLs, identifiers, and machine values.
- Body text starts at `16px` with a minimum `1.5` line-height.
- Supporting text may use `13px` only when it is not the sole way to understand
  a task or state.
- Headings use weight and measure for hierarchy. Do not add uppercase eyebrow
  labels as a substitute for a clear heading.
- Keep body copy between roughly 45–75 characters per line depending on the
  surface. Use `text-wrap: balance` for short headings.

## Geometry and elevation

- Radius scale: 8 / 12 / 16 / 20px. Pills are reserved for compact status or
  filter controls.
- Default surface radius is 16px; interactive controls generally use 12px.
- Use one clear separation method per surface: a border or a shadow. Do not
  stack a strong border, blur, and multiple shadows.
- Shadow scale is `--shadow-xs`, `--shadow-sm`, `--shadow-md`, and
  `--shadow-lg`. Shadows indicate hierarchy, not decoration.
- Use the 4/8 spacing rhythm: 4, 8, 12, 16, 24, 32, 40, 48, 64, 80px.

## Interaction states

All interactive controls need:

- A visible `:focus-visible` ring using `--focus`.
- A pressed state that does not shift surrounding layout.
- A disabled state with semantic `disabled`, reduced emphasis, and no action.
- Loading feedback that preserves the control's footprint.
- Success, warning, and error states that use both semantic color and clear
  copy. Error copy should explain recovery.
- At least 44px of touch area for primary mobile interactions, with at least
  8px between adjacent controls.

Use `.btn`, `.form-input`, `.surface-card`, and `.status-message-*` only when
they represent a genuine shared pattern. Route-specific composition remains in
the route/component that owns the task.

## Responsive rules

Design and verify mobile-first at 320, 375, 390/393, and 430px. The first
layout must work without horizontal scrolling, clipped labels, or controls
hidden behind the safe-area inset.

- Mobile gutter: 16px.
- Tablet gutter: 24px.
- Desktop gutter: 32px.
- Content max: 1200px; admin max: 1440px.
- Use `100dvh` for viewport-height surfaces.
- At 1024px and above, operational surfaces may use a sidebar or split layout;
  small screens should keep one primary reading/action path.
- Sticky action UI must reserve bottom space using `--safe-bottom`.
- Do not disable browser zoom.

## Motion

Motion is subtle and functional. The shared vocabulary uses 140ms press
feedback, 200ms state transitions, and 340ms entrance motion with a
decelerating curve. Prefer transform and opacity. Reduced-motion users receive
the final state without ornamental travel or looping animation.

## Industry theming

`src/lib/themes.ts` remains the source for industry identity, accent colors,
fallback colors, and background asset paths. The owner/profile content model is
separate. The public owner-facing theme set contains seven backgrounds: Default,
Barbershop, Photographer, Student, Freelancer, Makeup Artist, and Fitness Coach.
The requested `/images/...` paths are the primary paths; the repository currently
also provides existing `/themes/...` artwork as a safe fallback until those
exact public assets are supplied. No image is renamed, replaced, or generated by
the application. Existing legacy industry values remain readable, so changing
themes does not rewrite or invalidate existing profiles. These assets contain no
profile UI, text, names, buttons, or social icons. The artwork is rendered inside
the compact profile cover region. A failed custom or industry image falls through
to the configured theme artwork.

The public profile and owner preview share `ProfileCoverImage`. This keeps crop behavior consistent across
mobile and desktop while leaving profile copy, photos, contact actions, and
portfolio media in separate DOM layers. Owner selection uses native buttons
with `aria-pressed`, visible focus, a clear selected state, and the same visual
background treatment as the public card. The curated presets are prominent in
both the owner editor and activation wizard. Legacy styles remain readable for
existing records, but are not offered as new public selections. Theme selection
changes only the existing `industry` value; it does not add upload controls or
persistence fields.

### Theme asset treatment

- Mobile and desktop use `object-fit: cover` inside the compact profile cover;
  no fixed wallpaper layer is used.
- The cover image does not contain profile UI. Theme colors control the
  surrounding surface and text contrast.
- Owner previews and public cards use the same asset/fallback stack. A missing
  primary `/images/...` file resolves to the existing theme fallback rather than
  a broken image.
- Theme artwork is intentionally independent of profile text, buttons,
  contact information, profile photos, and portfolio images.

Theme surfaces should maintain readable contrast around the cover image.

## Owner editor

The authenticated owner workspace uses a sectioned editing model: Profile,
Photos, Portfolio, Services, Socials & Contact, Appearance, and Account &
Recovery. Desktop
uses a persistent section rail with a right-side public-card preview. Mobile
uses a compact Edit/Preview switch and a single section select so the primary
task stays readable at narrow iPhone widths.

The editor preview reuses the public profile's cover, identity, social icon row,
section navigation, profile photo style, contact-action visibility, and CTA validity
rules. Preview affordances are
representational rather than clickable. Save status is semantic: success,
recoverable warning, and failure use distinct text and icons. Dirty edits are
protected with a browser unload warning and Cancel only resets local draft
state.

### Portfolio & highlights

Portfolio projects are stored in `portfolio_projects` with child media in
`portfolio_project_images`. The additive `0011_portfolio_projects.sql`
migration copies legacy `portfolio_images` rows into one-image projects while
leaving the original table and records intact. Owners can edit project details,
feature and reorder projects, manage multiple images, and remove or replace
media through owner-authorized D1/R2 routes. Public cards render category
filters, featured work, project details, external links, and a swipe-friendly
image viewer without exposing storage keys or editing controls.

Portfolio storage limits are intentionally bounded before upload: 30 projects
per profile, 8 images per project, and 8 MB per JPG, PNG, or WEBP image. Image
bytes are signature-checked server-side and R2 keys are scoped to the owner’s
card before any mutation is accepted.

Media uploads remain bound to the existing API contracts. Profile and portfolio
uploads continue to use the existing R2 authorization and validation. Cover
records and objects remain preserved for compatibility, but cover upload/edit
controls and public cover rendering are intentionally removed from the current
experience. Portfolio project metadata and image mutations use the additive
project routes and bounded R2 cleanup paths.

## Admin workspace

The admin workspace is an Operate surface: dense enough for inventory work,
but quiet enough that status and next actions remain obvious. Desktop uses a
compact persistent sidebar; mobile keeps the same three destinations in a
functional labeled navigation row. Admin pages use the shared page header,
semantic notice states, tokenized buttons and fields, and border-led grouping
instead of decorative card grids.

The card directory is a responsive list rather than a wide table on phones.
Search is debounced before the existing directory API is called, and changing
search or filters returns the user to page one. Loading uses reserved skeleton
rows, errors offer retry, and empty states distinguish a new inventory from a
filtered result. Active cards expose their public destination as an openable
link; unclaimed cards do not pretend that their public profile is live.

Provisioning keeps the existing idempotency header and authorized URL response
unchanged. Generated NFC and public URLs remain visible only in the existing
authorized provisioning response, with explicit copy and export actions.
Clipboard failures are reported as failures and include a manual-copy path.
Card details use a native dialog for destructive revocation confirmation,
human-readable audit timestamps, and a separate one-time recovery presentation.
No admin UI stores or logs NFC secrets or recovery tokens.

## Public profile (Phase 1)

The public card is an editorial portfolio surface with a compact centered
navigation bar, compact cover, centered identity, circular outlined social
links, a prominent Save Contact action, and a divider-based section directory.
The directory is derived from public profile content and links to in-page
sections. It is presentation-only; section visibility and ordering are not
persisted. Visitor light/dark preference is local to the browser and does not
change the owner's saved appearance. The owner's appearance control continues
to use the existing authenticated persistence route. Profile photos support
Soft Fade, Classic Circle, and Rounded Square styles. Existing profiles default
to Classic Circle; newly claimed portfolio profiles default to Soft Fade. All
styles preserve the saved crop adjustments and original uploaded image.

The public profile and owner preview share the cover, identity, social icon, and
section-navigation components. Keep owner edit state, save behavior, and
preview media local to the existing editor architecture.
