import { MOCK_OWNER_PROFILE } from "@/components/owner/mock-profile";
export const MOCK_ADMIN_CARDS = [
    { id: "TB-2401", publicSlug: "marco-reyes", industry: "barbershop", status: "active", label: "Marco primary", ownerName: "Marco Reyes", business: "Marco's Barbershop", ownerAssigned: true, createdAt: "2026-11-16", updatedAt: "2026-11-21", lastActivity: "Profile preview viewed 12 min ago" },
    { id: "TB-2402", publicSlug: "janelle-santos", industry: "real-estate", status: "unclaimed", label: "November batch A", ownerAssigned: false, createdAt: "2026-11-18", updatedAt: "2026-11-18", lastActivity: "Card generated 2 days ago" },
    { id: "TB-2403", publicSlug: "kai-lim", industry: "photographer", status: "active", label: "Kai studio", ownerName: "Kai Lim", business: "Kai Lim Photography", ownerAssigned: true, createdAt: "2026-11-12", updatedAt: "2026-11-20", lastActivity: "Portfolio updated yesterday" },
    { id: "TB-2404", publicSlug: "", industry: "student", status: "unclaimed", label: "Campus ambassadors", ownerAssigned: false, createdAt: "2026-11-10", updatedAt: "2026-11-10", lastActivity: "Card generated 11 days ago" },
    { id: "TB-2399", publicSlug: "nina-velasco", industry: "makeup-artist", status: "revoked", label: "Replacement requested", ownerName: "Nina Velasco", business: "Nina Beauty Studio", ownerAssigned: true, createdAt: "2026-10-30", updatedAt: "2026-11-08", lastActivity: "Revoked 13 days ago" },
    { id: "TB-2398", publicSlug: "andre-ong", industry: "fitness-coach", status: "active", label: "Coach Andre", ownerName: "Andre Ong", business: "Move Better PH", ownerAssigned: true, createdAt: "2026-10-28", updatedAt: "2026-11-19", lastActivity: "Profile edited 2 days ago" },
    { id: "TB-2397", publicSlug: "", industry: "food", status: "unclaimed", label: "Holiday pop-up", ownerAssigned: false, createdAt: "2026-10-22", updatedAt: "2026-10-22", lastActivity: "Card generated 30 days ago" },
    { id: "TB-2395", publicSlug: "theo-cruz", industry: "freelancer", status: "active", label: "Theo freelance", ownerName: "Theo Cruz", business: "Theo Cruz Design", ownerAssigned: true, createdAt: "2026-10-18", updatedAt: "2026-11-15", lastActivity: "Public card viewed 6 days ago" }
];
export const MOCK_ACTIVITY = [
    { id: "activity-1", title: "Marco Reyes updated his profile", detail: "TB-2401 · Barbershop", time: "12 min ago", tone: "purple" },
    { id: "activity-2", title: "Card TB-2402 is ready to claim", detail: "Real Estate · November batch A", time: "2 days ago", tone: "warning" },
    { id: "activity-3", title: "Card TB-2399 was revoked", detail: "Makeup Artist · Replacement requested", time: "13 days ago", tone: "danger" }
];
export const MOCK_OWNER_PREVIEW = MOCK_OWNER_PROFILE;
export const STATUS_LABELS = { active: "Active", unclaimed: "Unclaimed", revoked: "Revoked" };
export const STATUS_STYLES = { active: "border border-success/25 bg-success-surface text-success", unclaimed: "border border-warning/25 bg-warning-surface text-warning", revoked: "border border-danger/25 bg-danger-surface text-danger" };
export function getPublicUrl(slug: any) {
    return `/card/${slug || "pending"}`;
}
export function getNfcUrl(slug: any) {
    return `https://tapbayan.cards/card/${slug || "pending"}`;
}
