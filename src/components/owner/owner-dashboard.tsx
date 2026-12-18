"use client";
import { AlertCircle, ArrowLeft, ArrowUpRight, Check, Copy, FileText, LogOut, ShieldCheck, UserRound, CircleHelp, CreditCard, ContactRound, Palette, Inbox, Gift } from "lucide-react";
import Link from "next/link";
import { Fragment, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { BookingEditor } from "@/components/editor/booking-editor";
import { ContactEditor } from "@/components/editor/contact-editor";
import { AppearanceEditor } from "@/components/editor/appearance-editor";
import { PortfolioEditor } from "@/components/editor/portfolio-editor";
import { ProfileForm } from "@/components/editor/profile-form";
import { getProfileIdentityLines } from "@/types/profile-identity";
import { SaveBar } from "@/components/editor/save-bar";
import { SocialEditor } from "@/components/editor/social-editor";
import { SkillsEditor } from "@/components/editor/skills-editor";
import { BusinessServicesEditor } from "@/components/editor/business-services-editor";
import { ResumeEditor } from "@/components/editor/resume-editor";
import { SectionsEditor } from "@/components/editor/sections-editor";
import { GoogleLinkButton } from "@/components/owner/google-link-button";
import { ProfilePhoto } from "@/components/profile/profile-photo";
import { buildProfileStatusSavePayload, cloneProfileDraft, EDITOR_SECTIONS, type EditorSectionId, getEditorStatus, getOwnerPublicCardPath, normalizeDraftInput, toProfileDraft, validateDraft } from "@/components/owner/owner-types";
import type { ProfileDraft } from "@/components/owner/owner-types";
import { createDraftPortfolioImageId } from "@/types/portfolio";
import { DEFAULT_IMAGE_ADJUSTMENT } from "@/types/image-adjustment";
import { getProfileNavigationSections } from "@/lib/profile-sections";
import { TapbayanLogo } from "@/components/brand/tapbayan-logo";
import { normalizePaymentQr } from "@/lib/payment-qr-client";
import { normalizeGalleryImage } from "@/lib/gallery-image-client";
import { GalleryEditor } from "@/components/editor/gallery-editor";
import { ReviewsModeration } from "@/components/owner/reviews-moderation";
import { ChristmasEditor } from "@/components/editor/christmas-editor";
import { cloneChristmasMode } from "@/types/christmas";
type NewPortfolioProjectDraft = { title: string; category: string; description: string; projectDate: string; externalUrl: string; featured: boolean };
const EMPTY_NEW_PORTFOLIO_PROJECT: NewPortfolioProjectDraft = { title: "", category: "General", description: "", projectDate: "", externalUrl: "", featured: false };
const sectionIcons = { profile: UserRound, appearance: Palette, content: FileText, christmas: Gift, "socials-contact": ContactRound, "privacy-security": ShieldCheck, "nfc-card": CreditCard, "help-support": CircleHelp };
const sectionDescriptions = { profile: "Your name, job title and photo", appearance: "Theme, cover art and photo style", content: "Edit, organize and show your sections", christmas: "Greeting and gift accounts for your ninong and ninang", "socials-contact": "Phone, email and social links", "privacy-security": "Sign-in, Google and visibility", "nfc-card": "Share your card and check taps", "help-support": "Guides and getting in touch" };
export function OwnerDashboard({ cardId, profileUpdatedAt, profile, ownerResume, initialGallery = [], initialSection, initialContentSection, cardStatus = "active", contactExchangeEnabled = false, unreadLeadCount = 0 }: any) {
    const router = useRouter();
    const selectedSection = initialSection ?? "profile";
    const initialDraft = { ...toProfileDraft(profile), gallery: initialGallery.map((album: any) => ({ ...album, photos: album.photos.map((photo: any) => ({ ...photo })) })), resume: ownerResume ? { ...ownerResume } : undefined };
    const [draft, setDraft] = useState<ProfileDraft>(initialDraft);
    const [savedDraft, setSavedDraft] = useState<ProfileDraft>(initialDraft);
    const [errors, setErrors] = useState<Record<string, any>>({});
    const [saving, setSaving] = useState(false);
    const [galleryUploading, setGalleryUploading] = useState(false);
    const [galleryFailedUploads, setGalleryFailedUploads] = useState<any[]>([]);
    const saveLock = useRef(false);
    const profileVersion = useRef(profileUpdatedAt);
    const [status, setStatus] = useState<any | undefined>();
    const [pendingProfileFile, setPendingProfileFile] = useState<any | undefined>();
    const [pendingCoverFile, setPendingCoverFile] = useState<any | undefined>();
    const [pendingBusinessLogoFile, setPendingBusinessLogoFile] = useState<any | undefined>();
    const [pendingResumeFile, setPendingResumeFile] = useState<any | undefined>();
    // A resized Christmas photo waiting for Save, with its local preview.
    const [pendingChristmasPhoto, setPendingChristmasPhoto] = useState<{ file: File; preview: string } | undefined>();
    const [christmasPhotoBusy, setChristmasPhotoBusy] = useState(false);
    const [christmasPhotoError, setChristmasPhotoError] = useState<string | undefined>();
    const [pendingPaymentFiles, setPendingPaymentFiles] = useState<Record<string, any>>({});
    const [pendingPortfolioFiles, setPendingPortfolioFiles] = useState<Record<string, any>>({});
    const [pendingPortfolioReplacements, setPendingPortfolioReplacements] = useState<Record<string, any>>({});
    const [addingPortfolioProject, setAddingPortfolioProject] = useState(false);
    const [newPortfolioProject, setNewPortfolioProject] = useState<NewPortfolioProjectDraft>(EMPTY_NEW_PORTFOLIO_PROJECT);
    const [newPortfolioProjectFiles, setNewPortfolioProjectFiles] = useState<any[]>([]);
    const [newPortfolioProjectPreviews, setNewPortfolioProjectPreviews] = useState<any[]>([]);
    const newPortfolioProjectPreviewUrls = useRef([]);
    const [deletedPortfolioIds, setDeletedPortfolioIds] = useState<any[]>([]);
    const [deletedPortfolioImageIds, setDeletedPortfolioImageIds] = useState<any[]>([]);
    const [activeSection, setActiveSection] = useState<EditorSectionId>(selectedSection);
    const [workspaceMode, setWorkspaceMode] = useState(initialSection ? "editor" : "manage");
    const [selectedContentId, setSelectedContentId] = useState(initialContentSection ?? null);
    const [cardUrlCopied, setCardUrlCopied] = useState(false);
    const [showSavedNotice, setShowSavedNotice] = useState(false);
    const savedNoticeTimeout = useRef<any>(null);
    const sectionHeadingRef = useRef<any>(null);
    const previousNavigationRef = useRef({ activeSection, workspaceMode });
    const hasNewPortfolioProjectDraft = JSON.stringify(newPortfolioProject) !== JSON.stringify(EMPTY_NEW_PORTFOLIO_PROJECT) || newPortfolioProjectFiles.length > 0;
    function updatePaymentMethod(method: any, changes: any) {
        setDraft((current: any) => ({ ...current, receivePayments: { ...current.receivePayments, methods: current.receivePayments.methods.map((item: any) => item.method === method ? { ...item, ...changes } : item) } }));
        setStatus(undefined);
    }
    function selectPaymentFile(method: any, file: any, options?: { enable?: boolean }) {
        if (!file) return;
        if (file.size > 32 * 1024 * 1024) {
            setStatus(getEditorStatus("error", "This image is too large to process. Choose another screenshot."));
            return;
        }
        const found = draft.receivePayments.methods.some((item: any) => item.method === method);
        if (!found && draft.receivePayments.methods.length >= 4) {
            setStatus(getEditorStatus("error", "You can add up to four payment methods."));
            return;
        }
        const preview = URL.createObjectURL(file);
        setPendingPaymentFiles((current) => {
            const old = current[method];
            if (old) {
                URL.revokeObjectURL(old.preview);
                if (old.stagedKey) void fetch("/api/upload", { method: "DELETE", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ storageKey: old.stagedKey }) });
            }
            return { ...current, [method]: { method, file, preview } };
        });
        setDraft((current: any) => ({ ...current, receivePayments: { ...current.receivePayments, methods: current.receivePayments.methods.some((item: any) => item.method === method) ? current.receivePayments.methods : [...current.receivePayments.methods, { method, imageUrl: "", storageKey: "", enabled: Boolean(options?.enable) }] } }));
        setStatus(undefined);
    }
    function clearPendingChristmasPhoto() {
        setPendingChristmasPhoto((current) => {
            if (current) URL.revokeObjectURL(current.preview);
            return undefined;
        });
    }
    async function selectChristmasPhoto(file: File) {
        setChristmasPhotoError(undefined);
        setChristmasPhotoBusy(true);
        try {
            const processed = await normalizeGalleryImage(file);
            const preview = URL.createObjectURL(processed);
            setPendingChristmasPhoto((current) => {
                if (current) URL.revokeObjectURL(current.preview);
                return { file: processed, preview };
            });
            setStatus(undefined);
        } catch (error) {
            setChristmasPhotoError(error instanceof Error ? error.message : "This photo could not be prepared. Try another photo.");
        } finally {
            setChristmasPhotoBusy(false);
        }
    }
    function removeChristmasPhoto() {
        clearPendingChristmasPhoto();
        setChristmasPhotoError(undefined);
        setDraft((current: ProfileDraft) => ({ ...current, christmas: { ...cloneChristmasMode(current.christmas), photoUrl: null } }));
        setStatus(undefined);
    }
    function updatePaymentConfig(changes: any) {
        setDraft((current: any) => ({ ...current, receivePayments: { ...current.receivePayments, ...changes } }));
        setStatus(undefined);
    }
    function removePaymentMethod(method: any) {
        if (!window.confirm("Remove this QR code? Visitors will no longer be able to view it after you save.")) return;
        const pending = pendingPaymentFiles[method];
        if (pending) URL.revokeObjectURL(pending.preview);
        if (pending?.stagedKey) void fetch("/api/upload", { method: "DELETE", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ storageKey: pending.stagedKey }) });
        setPendingPaymentFiles((current) => {
            const next = { ...current };
            delete next[method];
            return next;
        });
        setDraft((current: any) => ({ ...current, receivePayments: { ...current.receivePayments, methods: current.receivePayments.methods.filter((item: any) => item.method !== method) } }));
        setStatus(undefined);
    }
    const dirty = JSON.stringify(draft) !== JSON.stringify(savedDraft) || hasNewPortfolioProjectDraft || pendingProfileFile !== undefined || pendingCoverFile !== undefined || pendingBusinessLogoFile !== undefined || pendingResumeFile !== undefined || pendingChristmasPhoto !== undefined || Object.keys(pendingPaymentFiles).length > 0 || Object.keys(pendingPortfolioFiles).length > 0 || Object.keys(pendingPortfolioReplacements).length > 0 || deletedPortfolioIds.length > 0 || deletedPortfolioImageIds.length > 0;
    useEffect(() => {
        if (new URLSearchParams(window.location.search).get("saved") !== "1" || sessionStorage.getItem("tapbayan-profile-saved") !== "1") return;
        sessionStorage.removeItem("tapbayan-profile-saved");
        savedNoticeTimeout.current = window.setTimeout(() => {
            setShowSavedNotice(true);
            savedNoticeTimeout.current = window.setTimeout(() => setShowSavedNotice(false), 4000);
        }, 0);
        return () => {
            if (savedNoticeTimeout.current !== null) window.clearTimeout(savedNoticeTimeout.current);
        };
    }, []);
    useEffect(() => {
        if (!dirty) return;
        const warnBeforeExit = (event: any) => {
            event.preventDefault();
            event.returnValue = "";
        };
        window.addEventListener("beforeunload", warnBeforeExit);
        return () => window.removeEventListener("beforeunload", warnBeforeExit);
    }, [
        dirty
    ]);
    useEffect(() => {
        const previous = previousNavigationRef.current;
        if (previous.activeSection !== activeSection || previous.workspaceMode !== workspaceMode) {
            window.requestAnimationFrame(() => sectionHeadingRef.current?.focus());
        }
        previousNavigationRef.current = { activeSection, workspaceMode };
    }, [
        activeSection,
        workspaceMode
    ]);
    useEffect(() => () => newPortfolioProjectPreviewUrls.current.forEach((preview) => URL.revokeObjectURL(preview)), []);
    function clearFieldError(field: any) {
        setErrors((current) => {
            const next = { ...current };
            delete next[field];
            return next;
        });
    }
    function updateDraft(field: any, value: any) {
        setDraft((current: any) => ({ ...current, [field]: value }));
        if (field === "name" || field === "title" || field === "business" || field === "phone" || field === "email") clearFieldError(field);
        setStatus(undefined);
    }
    function setProfileImageAdjustment(adjustment: any) {
        setDraft((current: any) => ({ ...current, profileImageAdjustment: adjustment }));
        setStatus(undefined);
    }
    function setProfilePhotoShape(profilePhotoShape: any) {
        setDraft((current: any) => ({ ...current, profilePhotoShape }));
        setStatus(undefined);
    }
    function setProfilePhotoSoftFade(profilePhotoSoftFade: any) {
        setDraft((current: any) => ({ ...current, profilePhotoSoftFade }));
        setStatus(undefined);
    }
    function setCoverImageAdjustment(adjustment: any) {
        setDraft((current: any) => ({ ...current, coverImageAdjustment: adjustment }));
        setStatus(undefined);
    }
    function updatePortfolioImageAdjustment(projectId: any, imageId: any, adjustment: any) {
        setDraft((current: any) => ({ ...current, portfolio: current.portfolio.map((item: any) => item.id !== projectId ? item : { ...item, images: (item.images ?? []).map((image: any) => image.id === imageId ? { ...image, adjustment } : image) }) }));
        setStatus(undefined);
    }
    function setCtaEnabled(enabled: any) {
        setDraft((current: any) => ({ ...current, ctaEnabled: enabled }));
        clearFieldError("ctaLabel");
        clearFieldError("ctaUrl");
        setStatus(undefined);
    }
    function updateSocial(platform: any, changes: any) {
        setDraft((current: any) => ({ ...current, socials: current.socials.map((social: any) => social.platform === platform ? { ...social, ...changes } : social) }));
        setErrors((current) => {
            const nextSocials = { ...current.socials ?? {} };
            delete nextSocials[platform];
            if (Object.keys(nextSocials).length) return { ...current, socials: nextSocials };
            const next = { ...current };
            delete next.socials;
            return next;
        });
        setStatus(undefined);
    }
    function updateCta(field: any, value: any) {
        setDraft((current: any) => ({ ...current, cta: { label: current.cta?.label ?? "", url: current.cta?.url ?? "", [field]: value } }));
        clearFieldError(field === "label" ? "ctaLabel" : "ctaUrl");
        setStatus(undefined);
    }
    function addPortfolioProject(project: any, files: any) {
        const imageIds = project.images?.map((image: any) => image.id) ?? [];
        setDraft((current: any) => ({ ...current, portfolio: [...current.portfolio, project] }));
        setPendingPortfolioFiles((current) => ({ ...current, [project.id]: files.map((file: any, index: any) => ({ imageId: imageIds[index] ?? createDraftPortfolioImageId(), file })) }));
        newPortfolioProjectPreviewUrls.current.forEach((preview) => URL.revokeObjectURL(preview));
        newPortfolioProjectPreviewUrls.current = [];
        setNewPortfolioProject(EMPTY_NEW_PORTFOLIO_PROJECT);
        setNewPortfolioProjectFiles([]);
        setNewPortfolioProjectPreviews([]);
        setAddingPortfolioProject(false);
        setStatus(undefined);
    }
    function updateNewPortfolioProjectFiles(files: any) {
        newPortfolioProjectPreviewUrls.current.forEach((preview) => URL.revokeObjectURL(preview));
        newPortfolioProjectPreviewUrls.current = files.map((file: any) => URL.createObjectURL(file));
        setNewPortfolioProjectFiles(files);
        setNewPortfolioProjectPreviews(newPortfolioProjectPreviewUrls.current);
    }
    function updatePortfolioProject(id: any, changes: any) {
        setDraft((current: any) => ({ ...current, portfolio: current.portfolio.map((item: any) => item.id === id ? { ...item, ...changes } : item) }));
        setStatus(undefined);
    }
    function removePortfolioProject(id: any) {
        setDraft((current: any) => ({ ...current, portfolio: current.portfolio.filter((item: any) => item.id !== id) }));
        setPendingPortfolioFiles((current) => {
            const next = { ...current };
            delete next[id];
            return next;
        });
        setPendingPortfolioReplacements((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !key.startsWith(`${id}:`))));
        if (savedDraft.portfolio.some((item: any) => item.id === id)) setDeletedPortfolioIds((current) => current.includes(id) ? current : [
                ...current,
                id
            ]);
        setStatus(undefined);
    }
    function addPortfolioImages(projectId: any, files: any) {
        const currentProject = draft.portfolio.find((item: any) => item.id === projectId);
        const imageOffset = currentProject?.images?.length ?? (currentProject?.imageUrl ? 1 : 0);
        const newImages = files.map((file: any, index: any) => ({ id: createDraftPortfolioImageId(), imageUrl: URL.createObjectURL(file), alt: "Project preview", sortOrder: imageOffset + index, adjustment: { ...DEFAULT_IMAGE_ADJUSTMENT } }));
        setDraft((current: any) => ({ ...current, portfolio: current.portfolio.map((item: any) => item.id === projectId ? { ...item, images: [...item.images ?? [], ...newImages], imageUrl: item.imageUrl ?? newImages[0]?.imageUrl } : item) }));
        setPendingPortfolioFiles((current) => ({ ...current, [projectId]: [...current[projectId] ?? [], ...files.map((file: any, index: any) => ({ imageId: newImages[index].id, file }))] }));
        setStatus(undefined);
    }
    function removePortfolioImage(projectId: any, imageId: any) {
        setDraft((current: any) => ({ ...current, portfolio: current.portfolio.map((item: any) => item.id === projectId ? { ...item, images: (item.images ?? []).filter((image: any) => image.id !== imageId), imageUrl: (item.images ?? []).find((image: any) => image.id !== imageId)?.imageUrl } : item) }));
        setPendingPortfolioFiles((current) => ({ ...current, [projectId]: (current[projectId] ?? []).filter((entry: any) => entry.imageId !== imageId) }));
        setPendingPortfolioReplacements((current) => {
            const next = { ...current };
            delete next[`${projectId}:${imageId}`];
            return next;
        });
        if (savedDraft.portfolio.some((item: any) => item.id === projectId && item.images?.some((image: any) => image.id === imageId))) setDeletedPortfolioImageIds((current) => current.includes(imageId) ? current : [
                ...current,
                imageId
            ]);
        setStatus(undefined);
    }
    function replacePortfolioImage(projectId: any, imageId: any, file: any) {
        const previewUrl = URL.createObjectURL(file);
        setDraft((current: any) => ({
                ...current,
                portfolio: current.portfolio.map((item: any) => item.id === projectId ? { ...item, images: (item.images ?? []).map((image: any) => image.id === imageId ? { ...image, imageUrl: previewUrl, adjustment: { ...DEFAULT_IMAGE_ADJUSTMENT } } : image), imageUrl: (item.images ?? []).find((image: any) => image.id === imageId)?.id === imageId ? previewUrl : item.imageUrl } : item)
            }));
        if (projectId.startsWith("draft-project-")) setPendingPortfolioFiles((current) => ({ ...current, [projectId]: (current[projectId] ?? []).map((entry: any) => entry.imageId === imageId ? { imageId, file } : entry) }));
        else setPendingPortfolioReplacements((current) => ({
                ...current,
                [`${projectId}:${imageId}`]: file
            }));
        setStatus(undefined);
    }
    function movePortfolioProject(id: any, direction: any) {
        setDraft((current: any) => {
            const index = current.portfolio.findIndex((item: any) => item.id === id);
            const target = index + direction;
            if (index < 0 || target < 0 || target >= current.portfolio.length) return current;
            const portfolio = [
                ...current.portfolio
            ];
            [portfolio[index], portfolio[target]] = [
                portfolio[target],
                portfolio[index]
            ];
            return { ...current, portfolio: portfolio.map((item, itemIndex) => ({ ...item, sortOrder: itemIndex })) };
        });
        setStatus(undefined);
    }
    async function uploadMedia(file: any, kind: any, item?: any, sortOrder = 0, projectId?: any, replaceImageId?: any, adjustment = DEFAULT_IMAGE_ADJUSTMENT) {
        const form = new FormData();
        form.append("file", file);
        form.append("kind", kind);
        if (item) {
            form.append("title", item.title);
            form.append("altText", item.alt ?? item.title);
            form.append("sortOrder", String(sortOrder));
        }
        if (projectId) form.append("projectId", projectId);
        if (replaceImageId) form.append("replaceImageId", replaceImageId);
        form.append("adjustment", JSON.stringify(adjustment));
        const response = await fetch("/api/upload", { method: "POST", credentials: "same-origin", body: form });
        const body = await response.json().catch(() => null);
        if (!response.ok || !body?.success) throw new Error(body?.error || "Unable to upload image.");
        return body;
    }
    function sectionForErrors(nextErrors: any) {
        if (nextErrors.name || nextErrors.title || nextErrors.business) return "profile";
        if (nextErrors.phone || nextErrors.email || nextErrors.socials) return "socials-contact";
        if (nextErrors.christmas) return "christmas";
        if (nextErrors.ctaLabel || nextErrors.ctaUrl || nextErrors.expertise || nextErrors.businessDetails || nextErrors.content || nextErrors.portfolio) return "content";
        return "profile";
    }
    function handleSave() {
        const normalizedDraft = normalizeDraftInput(draft);
        if (normalizedDraft !== draft) setDraft(normalizedDraft);
        return saveDraft(normalizedDraft);
    }
    async function saveDraft(draft: ProfileDraft) {
        if (galleryUploading) {
            setStatus(getEditorStatus("warning", "Wait for Gallery uploads to finish before saving."));
            return;
        }
        if (galleryFailedUploads.length) {
            setActiveSection("content");
            setSelectedContentId("gallery");
            setWorkspaceMode("editor");
            const names = galleryFailedUploads.slice(0, 3).join(", ");
            const remaining = galleryFailedUploads.length > 3 ? ` and ${galleryFailedUploads.length - 3} more` : "";
            setStatus(getEditorStatus("warning", `Retry or remove failed Gallery photos before saving: ${names}${remaining}.`));
            return;
        }
        if (draft.gallery.some((album: any) => !album.title.trim())) {
            setActiveSection("content");
            setSelectedContentId("gallery");
            setWorkspaceMode("editor");
            setStatus(getEditorStatus("error", "Add a name to each Gallery album before saving."));
            return;
        }
        if (saveLock.current || saving) return;
        if (!dirty && !pendingProfileFile && !pendingCoverFile && !pendingBusinessLogoFile && !pendingResumeFile && !Object.keys(pendingPortfolioFiles).length && !Object.keys(pendingPortfolioReplacements).length && !deletedPortfolioIds.length && !deletedPortfolioImageIds.length) {
            setStatus(getEditorStatus("success", "Everything is up to date."));
            setWorkspaceMode("manage");
            return;
        }
        if (hasNewPortfolioProjectDraft) {
            setErrors({ portfolio: "Finish creating this project before saving your changes." });
            setActiveSection("content");
            setSelectedContentId("projects");
            setAddingPortfolioProject(true);
            setWorkspaceMode("editor");
            setStatus(getEditorStatus("warning", "Finish creating this project before saving your changes."));
            return;
        }
        const nextErrors = validateDraft(draft);
        setErrors(nextErrors);
        if (Object.keys(nextErrors).length) {
            const target = sectionForErrors(nextErrors);
            setActiveSection(target);
            if (nextErrors.expertise) setSelectedContentId("skills");
            else if (nextErrors.businessDetails) setSelectedContentId("work-services");
            else if (nextErrors.ctaLabel || nextErrors.ctaUrl) setSelectedContentId("booking");
            else if (nextErrors.portfolio) setSelectedContentId("projects");
            else if (nextErrors.contentSection) setSelectedContentId(nextErrors.contentSection);
            setWorkspaceMode("editor");
            setStatus(getEditorStatus("warning", nextErrors.christmas && Object.keys(nextErrors).length === 1 ? nextErrors.christmas : "Review the highlighted fields before saving."));
            return;
        }
        saveLock.current = true;
        setSaving(true);
        setStatus(getEditorStatus("warning", "Saving Changes..."));
        let mediaMutationStarted = false;
        let stagedResumeForRetry: any;
        const stagedPortfolioKeys = [];
        const stagedPaymentKeys = [];
        try {
            let nextProfileImageUrl = draft.profileImageUrl ?? null;
            if (pendingProfileFile) {
                mediaMutationStarted = true;
                setStatus(getEditorStatus("warning", "Uploading profile photo…"));
                const uploaded = await uploadMedia(pendingProfileFile, "profile", undefined, 0, undefined, undefined, draft.profileImageAdjustment);
                nextProfileImageUrl = uploaded.imageUrl ?? null;
            } else if (pendingProfileFile === null) {
                nextProfileImageUrl = null;
            }
            let nextCoverImageUrl = draft.coverImageUrl ?? null;
            if (pendingCoverFile) {
                mediaMutationStarted = true;
                setStatus(getEditorStatus("warning", "Uploading cover photo…"));
                const uploaded = await uploadMedia(pendingCoverFile, "cover", undefined, 0, undefined, undefined, draft.coverImageAdjustment);
                nextCoverImageUrl = uploaded.imageUrl ?? null;
            } else if (pendingCoverFile === null) {
                nextCoverImageUrl = null;
            }
            let nextBusinessLogoUrl = draft.businessLogoUrl ?? null;
            if (pendingBusinessLogoFile) {
                mediaMutationStarted = true;
                setStatus(getEditorStatus("warning", "Uploading business logo…"));
                const uploaded = await uploadMedia(pendingBusinessLogoFile, "business-logo");
                nextBusinessLogoUrl = uploaded.imageUrl ?? null;
            } else if (pendingBusinessLogoFile === null) {
                nextBusinessLogoUrl = null;
            }
            let nextChristmasPhotoUrl = draft.christmas?.photoUrl ?? null;
            if (pendingChristmasPhoto) {
                mediaMutationStarted = true;
                setStatus(getEditorStatus("warning", "Uploading Christmas photo…"));
                const uploaded = await uploadMedia(pendingChristmasPhoto.file, "christmas");
                nextChristmasPhotoUrl = uploaded.imageUrl ?? null;
            }
            let nextResume = draft.resume ?? null;
            if (pendingResumeFile) {
                mediaMutationStarted = true;
                if (draft.resume?.storageKey && draft.resume.storageKey !== savedDraft.resume?.storageKey) {
                    nextResume = draft.resume;
                } else {
                    setStatus(getEditorStatus("warning", "Uploading résumé PDF…"));
                    const uploaded = await uploadMedia(pendingResumeFile, "resume");
                    if (!uploaded.storageKey || !uploaded.fileName) throw new Error("The résumé was uploaded but its details were not returned.");
                    nextResume = { storageKey: uploaded.storageKey, fileName: uploaded.fileName, title: draft.resume?.title ?? "", isPublic: draft.resume?.isPublic ?? false };
                }
                stagedResumeForRetry = nextResume ?? undefined;
            } else if (pendingResumeFile === null) {
                nextResume = null;
            }
            const paymentMethods = [];
            for (const method of draft.receivePayments.methods){
                const pending = pendingPaymentFiles[method.method];
                if (!pending && (!method.storageKey || !method.imageUrl)) continue;
                if (pending) {
                    mediaMutationStarted = true;
                    setStatus(getEditorStatus("warning", `Checking ${method.method} QR code…`));
                    let uploaded;
                    if (pending.stagedKey && pending.stagedUrl) uploaded = { success: true, storageKey: pending.stagedKey, imageUrl: pending.stagedUrl };
                    else {
                        setStatus(getEditorStatus("warning", "Processing payment QR screenshot…"));
                        const normalizedFile = await normalizePaymentQr(pending.file);
                        setStatus(getEditorStatus("warning", "Uploading payment QR screenshot…"));
                        uploaded = await uploadMedia(normalizedFile, "payment-qr");
                    }
                    if (!uploaded.storageKey || !uploaded.imageUrl) throw new Error("Payment QR upload did not return a staged reference.");
                    stagedPaymentKeys.push(uploaded.storageKey);
                    setPendingPaymentFiles((current) => ({ ...current, [method.method]: { ...pending, stagedKey: uploaded.storageKey, stagedUrl: uploaded.imageUrl } }));
                    paymentMethods.push({ ...method, storageKey: uploaded.storageKey, imageUrl: uploaded.imageUrl });
                } else paymentMethods.push(method);
            }
            const portfolioSnapshot = [];
            for (const [projectIndex, item] of draft.portfolio.entries()){
                if (deletedPortfolioIds.includes(item.id)) continue;
                const images = [];
                for (const [imageIndex, image] of (item.images ?? []).entries()){
                    const pendingFile = pendingPortfolioReplacements[`${item.id}:${image.id}`] ?? pendingPortfolioFiles[item.id]?.find((entry: any) => entry.imageId === image.id)?.file;
                    let storageKey = image.storageKey;
                    let imageUrl = image.imageUrl;
                    if (pendingFile) {
                        mediaMutationStarted = true;
                        setStatus(getEditorStatus("warning", "Staging portfolio image…"));
                        const uploaded = await uploadMedia(pendingFile, "portfolio", item, image.sortOrder ?? imageIndex, undefined, undefined, image.adjustment ?? DEFAULT_IMAGE_ADJUSTMENT);
                        if (!uploaded.storageKey || !uploaded.imageUrl) throw new Error("Portfolio image upload did not return a staged media reference.");
                        storageKey = uploaded.storageKey;
                        imageUrl = uploaded.imageUrl;
                        stagedPortfolioKeys.push(storageKey);
                    }
                    if (!storageKey || !imageUrl) throw new Error("A portfolio image is missing its saved media reference.");
                    images.push({ id: image.id, storageKey, imageUrl, altText: image.alt ?? item.title, sortOrder: image.sortOrder ?? imageIndex, adjustment: image.adjustment ?? DEFAULT_IMAGE_ADJUSTMENT });
                }
                portfolioSnapshot.push({ id: item.id, title: item.title, category: item.category || "General", description: item.description || "", projectDate: item.projectDate || "", externalUrl: item.externalUrl || "", featured: Boolean(item.featured), sortOrder: item.sortOrder ?? projectIndex, images });
            }
            setStatus(getEditorStatus("warning", "Saving profile and portfolio…"));
            const statusToSave = { ...draft.profileStatus, text: draft.profileStatus.type === "custom" ? draft.profileStatus.text.trim() : draft.profileStatus.type === "song-on-repeat" ? draft.profileStatus.music.title.trim() : draft.profileStatus.text.trim(), music: { ...draft.profileStatus.music, artist: draft.profileStatus.music.artist.trim(), url: draft.profileStatus.music.url.trim() } };
            const profileStatusPayload = buildProfileStatusSavePayload(statusToSave);
            const hasSavedPaymentConfig = savedDraft.receivePayments.enabled || savedDraft.receivePayments.methods.length > 0;
            const response = await fetch("/api/owner/profile", {
                method: "PUT",
                credentials: "same-origin",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({
                    cardId,
                    expectedUpdatedAt: profileVersion.current,
                    portfolio: portfolioSnapshot,
                    gallery: draft.gallery,
                    profile: {
                        name: draft.name,
                        title: draft.title,
                        business: draft.business,
                        identity: draft.identity,
                        bio: draft.bio,
                        industry: draft.industry,
                        profileImageUrl: nextProfileImageUrl,
                        profileImageAdjustment: draft.profileImageAdjustment,
                        profilePhotoStyle: draft.profilePhotoStyle ?? "classic-circle",
                        profilePhotoShape: draft.profilePhotoShape,
                        profilePhotoSoftFade: draft.profilePhotoSoftFade,
                        coverImageUrl: nextCoverImageUrl,
                        coverImageAdjustment: draft.coverImageAdjustment,
                        professionCover: draft.professionCover,
                        sectionsConfig: draft.sectionsConfig,
                        sectionContent: draft.sectionContent,
                        appearanceMode: draft.appearanceMode ?? "light",
                        songOnRepeat: profileStatusPayload.music,
                        profileStatus: profileStatusPayload,
                        skills: draft.skills,
                        certifications: draft.certifications,
                        businessName: draft.businessName,
                        businessDescription: draft.businessDescription,
                        businessLogoUrl: nextBusinessLogoUrl,
                        businessWebsite: draft.businessWebsite,
                        businessServices: draft.businessServices,
                        businessLinks: draft.businessLinks,
                        resume: nextResume,
                        ...draft.receivePayments.enabled || paymentMethods.length || hasSavedPaymentConfig ? { receivePayments: { enabled: draft.receivePayments.enabled, methods: paymentMethods } } : {},
                        christmas: { ...cloneChristmasMode(draft.christmas), photoUrl: nextChristmasPhotoUrl },
                        contact: { phone: draft.phone, email: draft.email },
                        cta: draft.ctaEnabled ? draft.cta : null
                    },
                    socialLinks: draft.socials
                })
            });
            const body = await response.json().catch(() => null);
            if (!response.ok || !body?.success) throw new Error(body?.error || "Unable to save profile.");
            if (body.profile?.updatedAt) profileVersion.current = body.profile.updatedAt;
            stagedPortfolioKeys.length = 0;
            const nextPortfolio = (body.portfolio ?? []).map((project: any) => ({
                    id: project.id,
                    title: project.title,
                    category: project.category,
                    description: project.description,
                    projectDate: project.projectDate ?? undefined,
                    externalUrl: project.externalUrl ?? undefined,
                    featured: project.featured,
                    sortOrder: project.sortOrder,
                    images: project.images.map((image: any) => ({ id: image.id, imageUrl: image.imageUrl ?? undefined, alt: image.altText, sortOrder: image.sortOrder, adjustment: image.adjustment, storageKey: image.storageKey })),
                    imageUrl: project.images[0]?.imageUrl ?? undefined,
                    alt: project.images[0]?.altText
                }));
            const nextDraft = cloneProfileDraft({
                ...draft,
                profileImageUrl: nextProfileImageUrl ?? undefined,
                coverImageUrl: nextCoverImageUrl ?? undefined,
                businessLogoUrl: nextBusinessLogoUrl ?? undefined,
                resume: nextResume ?? undefined,
                christmas: { ...cloneChristmasMode(draft.christmas), photoUrl: nextChristmasPhotoUrl },
                receivePayments: { enabled: draft.receivePayments.enabled, methods: paymentMethods },
                profileStatus: { ...statusToSave, ...body.profile?.profileStatus ? body.profile.profileStatus : {}, changed: false },
                appearanceMode: draft.appearanceMode ?? "light",
                portfolio: nextPortfolio,
                gallery: body.gallery ?? draft.gallery
            });
            setDraft(nextDraft);
            setSavedDraft(nextDraft);
            setPendingProfileFile(undefined);
            setPendingCoverFile(undefined);
            setPendingBusinessLogoFile(undefined);
            setPendingResumeFile(undefined);
            clearPendingChristmasPhoto();
            Object.values(pendingPaymentFiles).forEach((item) => item && URL.revokeObjectURL(item.preview));
            setPendingPaymentFiles({});
            stagedPaymentKeys.length = 0;
            setPendingPortfolioFiles({});
            setPendingPortfolioReplacements({});
            setDeletedPortfolioIds([]);
            setDeletedPortfolioImageIds([]);
            sessionStorage.setItem("tapbayan-profile-saved", "1");
            router.replace(`${getOwnerPublicCardPath(profile.slug)}?saved=1`);
        } catch (error) {
            await Promise.all(stagedPortfolioKeys.map((storageKey) => fetch("/api/upload", { method: "DELETE", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ storageKey }) }).catch(() => undefined)));
            // Keep staged payment uploads for retry; staged media expires through the existing cleanup path.
            const message = error instanceof Error ? error.message : "Unable to save profile.";
            if (stagedResumeForRetry) setDraft((current: any) => ({ ...current, resume: { ...stagedResumeForRetry, title: current.resume?.title ?? stagedResumeForRetry.title, isPublic: current.resume?.isPublic ?? stagedResumeForRetry.isPublic } }));
            setStatus(getEditorStatus("error", message + (mediaMutationStarted ? " Published profile and portfolio changes were not committed." : "")));
        } finally{
            saveLock.current = false;
            setSaving(false);
        }
    }
    function handleCancel() {
        const stagedKey = draft.resume?.storageKey;
        if (stagedKey && stagedKey !== savedDraft.resume?.storageKey) void fetch("/api/resume/staged", { method: "DELETE", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ storageKey: stagedKey }) });
        const savedGalleryKeys = new Set(savedDraft.gallery.flatMap((album: any) => album.photos.map((photo: any) => photo.storageKey)));
        for (const photo of draft.gallery.flatMap((album: any) => album.photos))if (photo.staged && !savedGalleryKeys.has(photo.storageKey)) void fetch("/api/upload", { method: "DELETE", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ storageKey: photo.storageKey }) });
        setDraft(cloneProfileDraft(savedDraft));
        clearPendingChristmasPhoto();
        setChristmasPhotoError(undefined);
        Object.values(pendingPaymentFiles).forEach((item) => item && URL.revokeObjectURL(item.preview));
        setPendingPaymentFiles({});
        setErrors({});
        setPendingProfileFile(undefined);
        setPendingCoverFile(undefined);
        setPendingBusinessLogoFile(undefined);
        setPendingResumeFile(undefined);
        setPendingPortfolioFiles({});
        setPendingPortfolioReplacements({});
        setDeletedPortfolioIds([]);
        setDeletedPortfolioImageIds([]);
        newPortfolioProjectPreviewUrls.current.forEach((preview) => URL.revokeObjectURL(preview));
        newPortfolioProjectPreviewUrls.current = [];
        setNewPortfolioProject(EMPTY_NEW_PORTFOLIO_PROJECT);
        setNewPortfolioProjectFiles([]);
        setNewPortfolioProjectPreviews([]);
        setAddingPortfolioProject(false);
        setStatus(getEditorStatus("warning", "Local edits discarded. Previously saved media was not changed."));
    }
    async function logout() {
        if (dirty && !window.confirm("You have unsaved changes. Log out and discard them?")) return;
        await fetch("/api/owner/logout", { method: "POST", credentials: "same-origin" });
        router.push("/");
    }
    function navigateTo(section: any, contentId?: any) {
        setActiveSection(section);
        setWorkspaceMode("editor");
        if (section === "content" && contentId) setSelectedContentId(contentId);
    }
    async function copyPublicLink() {
        try {
            await navigator.clipboard.writeText(`${window.location.origin}${getOwnerPublicCardPath(profile.slug)}`);
            setCardUrlCopied(true);
            setStatus(getEditorStatus("success", "Public profile link copied."));
            window.setTimeout(() => setCardUrlCopied(false), 1800);
        } catch  {
            setStatus(getEditorStatus("error", "Unable to copy the public profile link."));
        }
    }
    const editorSectionProps = {
        draft,
        errors,
        profile,
        contactExchangeEnabled,
        onGalleryUploadingChange: setGalleryUploading,
        onGalleryFailedUploadsChange: setGalleryFailedUploads,
        pendingPaymentFiles,
        updatePaymentConfig,
        updatePaymentMethod,
        selectPaymentFile,
        removePaymentMethod,
        christmasPhotoPreview: pendingChristmasPhoto?.preview ?? draft.christmas?.photoUrl ?? null,
        christmasPhotoBusy,
        christmasPhotoError,
        selectChristmasPhoto,
        removeChristmasPhoto,
        navigateTo,
        updateDraft,
        updateSocial,
        updateCta,
        setCtaEnabled,
        addPortfolioProject,
        updatePortfolioProject,
        removePortfolioProject,
        addPortfolioImages,
        removePortfolioImage,
        replacePortfolioImage,
        updatePortfolioImageAdjustment,
        movePortfolioProject,
        setPendingProfileFile,
        setPendingCoverFile,
        setPendingBusinessLogoFile,
        setPendingResumeFile,
        pendingResumeFile,
        setProfileImageAdjustment,
        setProfilePhotoShape,
        setProfilePhotoSoftFade,
        setCoverImageAdjustment,
        logout,
        newPortfolioProject,
        newPortfolioProjectFiles,
        newPortfolioProjectPreviews,
        addingPortfolioProject,
        setNewPortfolioProject,
        updateNewPortfolioProjectFiles,
        toggleAddingPortfolioProject: () => setAddingPortfolioProject((value) => !value)
    };
    const publicUrl = getOwnerPublicCardPath(profile.slug);
    const publicSections = getProfileNavigationSections(draft, { gallery: draft.gallery.some((album: any) => album.photos.length > 0) });
    const saveBarVisible = dirty || saving || galleryUploading || status?.tone === "error";
    return <main className={`manage-theme owner-management min-h-dvh overflow-x-hidden bg-background text-text-primary public-profile-page public-profile-page--${draft.appearanceMode ?? "light"}`} data-appearance={draft.appearanceMode ?? "light"} data-manage-theme={draft.appearanceMode ?? "light"}>
      <header className="manage-topbar border-b border-border pt-[var(--safe-top)]">
        <div className="content-shell flex min-h-14 items-center justify-between gap-3 py-2">
          <Link href={getOwnerPublicCardPath(profile.slug)} onClick={(event) => { if (saving) event.preventDefault(); }} aria-disabled={saving || undefined} className="flex min-h-11 items-center">
            <TapbayanLogo className="h-11 w-11" appearance={draft.appearanceMode ?? "light"} alt="Tapbayan Cards" />
          </Link>
        </div>
      </header>
      <div className={`content-shell owner-editor-scroll-content${saveBarVisible ? " has-fixed-save-bar" : ""} pb-10 pt-5 sm:pt-8`}>
        {workspaceMode === "manage" ? <>
          <section className="owner-overview" aria-labelledby="manage-title">
            <div className="owner-overview-identity">
              <div className="owner-overview-avatar"><ProfilePhoto name={draft.name} imageUrl={draft.profileImageUrl} adjustment={draft.profileImageAdjustment} shape="square" softFade={draft.profilePhotoSoftFade} /></div>
              <div className="min-w-0">
                <h1 id="manage-title" className="owner-overview-name">{draft.name || "Your name"}</h1>
                <p className="mt-1 text-sm text-text-secondary">
                  {getProfileIdentityLines(draft)[0]?.value || (draft.identity?.profileType === "student" ? "Add your school details in Profile" : "Add a job title in Profile")}
                </p>
              </div>
            </div>
            <div className="owner-overview-actions">
              <span className="owner-card-status">
                <span className="owner-status-dot" />
                Card · {cardStatus === "active" ? "Active" : cardStatus === "revoked" ? "Inactive" : "Not activated"}
              </span>
            </div>
          </section>
          <nav className="owner-management-nav mt-4" aria-label="Profile management">
            {EDITOR_SECTIONS.map((section) => {
              const Icon = sectionIcons[section.id];
              return <Fragment key={section.id}>
              {section.id === "help-support" ? <Link href="/my-card/leads" className="owner-management-link">
                <span className="owner-management-icon"><Inbox aria-hidden="true" size={18} /></span>
                <span className="owner-management-link-copy"><span>Contacts</span><small>People who sent you their details</small></span>
                {unreadLeadCount > 0 ? <span className="owner-lead-unread-count" aria-label={`${unreadLeadCount} unread contacts`}>
                  {unreadLeadCount > 99 ? "99+" : unreadLeadCount}
                </span> : null}
                <ArrowUpRight aria-hidden="true" className="owner-management-arrow" size={16} />
              </Link> : null}
              <button key={section.id} type="button" className="owner-management-link" onClick={() => navigateTo(section.id)}>
                <span className="owner-management-icon"><Icon aria-hidden="true" size={18} /></span>
                <span className="owner-management-link-copy"><span>{section.label}</span><small>{sectionDescriptions[section.id]}</small></span>
                <ArrowUpRight aria-hidden="true" className="owner-management-arrow" size={16} />
              </button>
            </Fragment>;
            })}
          </nav>
          <footer className="owner-management-footer">Powered by Tapbayan</footer>
        </> : null}
        {workspaceMode === "editor" ? <>
          <div className={`owner-editor-heading${activeSection === "content" ? " owner-content-page-heading" : ""}`}>
            <button type="button" disabled={galleryUploading || galleryFailedUploads.length> 0} onClick={() => setWorkspaceMode("manage")} className="profile-back-link min-h-11 disabled:opacity-50" >
              <ArrowLeft aria-hidden="true" size={17} />
              Back to Manage
            </button>
            <div className={`mt-3 ${activeSection === "content" ? "" : "border-b border-border pb-4"}`}>
              <h1 id="editor-section-heading" ref={sectionHeadingRef} tabIndex={-1} className="section-title mt-1">
                {EDITOR_SECTIONS.find((item) => item.id === activeSection)?.label}
              </h1>
              {activeSection === "content" ? <p className="owner-content-page-description">Manage what visitors see on your profile.</p> : null}
            </div>
          </div>
          {Object.keys(errors).length ? <div role="alert" className="mt-5 flex items-start gap-3 border border-danger/30 bg-danger-surface p-4 text-sm font-semibold text-danger">
            <AlertCircle aria-hidden="true" className="mt-0.5 shrink-0" size={17} />
            <p>
              {errors.expertise ?? errors.businessDetails ?? errors.content ?? errors.portfolio ?? "Check the highlighted fields and fix them before saving."}
            </p>
          </div> : null}
          {activeSection === "content" ? <div className="mt-5">
            <SectionsEditor
              mode="configuration"
              draft={draft}
              config={draft.sectionsConfig}
              content={draft.sectionContent}
              visibleCount={publicSections.length}
              selectedContentId={selectedContentId}
              onConfigChange={(value: any) => updateDraft("sectionsConfig", value)}
              onContentChange={(value: any) => updateDraft("sectionContent", value)}
              renderInlineEditor={(section: any) => <ContentSection id={section.id} props={editorSectionProps} />}
              key={selectedContentId ?? "content"}
            />
          </div> : <div className="mt-5">
            <EditorSection section={activeSection} props={editorSectionProps} info={{ cardStatus, publicUrl, onCopy: copyPublicLink, copied: cardUrlCopied }} />
          </div>}
        </> : null}
      </div>
      <SaveBar appearance={draft.appearanceMode ?? "light"} dirty={dirty} saving={saving} disabled={galleryUploading} status={status} onSave={handleSave} onCancel={handleCancel} />
      {saving ? <SavingOverlay appearance={draft.appearanceMode ?? "light"} /> : null}
      {showSavedNotice ? <div role="status" className="owner-saved-notice">Changes saved successfully</div> : null}
    </main>;
}
function EditorSection({ section, props, info }: any) {
    switch(section){
        case "profile": return <ProfileForm draft={props.draft} errors={props.errors} onChange={props.updateDraft} />;
        case "appearance": return <AppearanceEditor
              industry={props.draft.industry}
              professionCover={props.draft.professionCover ?? null}
              onProfessionCoverChange={(value: any) => props.updateDraft("professionCover", value)}
              profileImageUrl={props.draft.profileImageUrl}
              profileName={props.draft.name}
              profileImageAdjustment={props.draft.profileImageAdjustment}
              profilePhotoShape={props.draft.profilePhotoShape}
              profilePhotoSoftFade={props.draft.profilePhotoSoftFade}
              onProfileImageChange={(url: any) => {
                    props.updateDraft("profileImageUrl", url ?? "");
                    if (url) props.setProfileImageAdjustment({ ...DEFAULT_IMAGE_ADJUSTMENT });
                }}
              onProfileFileChange={props.setPendingProfileFile}
              onProfilePhotoShapeChange={props.setProfilePhotoShape}
              onProfilePhotoSoftFadeChange={props.setProfilePhotoSoftFade}
              onProfileImageAdjustmentChange={props.setProfileImageAdjustment}
              coverImageUrl={props.draft.coverImageUrl}
              coverImageAdjustment={props.draft.coverImageAdjustment}
              onCoverChange={(url: any) => {
                    props.updateDraft("coverImageUrl", url ?? "");
                    props.setCoverImageAdjustment({ ...DEFAULT_IMAGE_ADJUSTMENT });
                }}
              onCoverFileChange={props.setPendingCoverFile}
              onCoverAdjustmentChange={props.setCoverImageAdjustment}
              profileStatus={props.draft.profileStatus}
              onProfileStatusChange={(value: any) => props.updateDraft("profileStatus", value)}
            />;
        case "socials-contact": return <div className="space-y-10">
              <ContactEditor draft={props.draft} errors={props.errors} onChange={props.updateDraft} />
              <div className="border-t border-border pt-7">
                <SocialEditor draft={props.draft} errors={props.errors} onToggle={(platform: any) => props.updateSocial(platform, { enabled: !props.draft.socials.find((social: any) => social.platform === platform)?.enabled })} onUrlChange={(platform: any, url: any) => props.updateSocial(platform, { url })} />
              </div>
            </div>;
        case "privacy-security": return <PrivacySecurityPanel
              draft={props.draft}
              navigateTo={props.navigateTo}
              onLogout={props.logout}
              contactExchangeEnabled={props.contactExchangeEnabled}
              pendingPaymentFiles={props.pendingPaymentFiles}
              onPaymentToggle={(enabled: any) => props.updatePaymentConfig({ enabled })}
              onPaymentMethodChange={props.updatePaymentMethod}
              onPaymentFile={props.selectPaymentFile}
              onRemovePayment={props.removePaymentMethod}
            />;
        case "christmas": return <ChristmasEditor
              value={cloneChristmasMode(props.draft.christmas)}
              profileName={props.draft.name}
              error={props.errors.christmas}
              onChange={(value: any) => props.updateDraft("christmas", value)}
              photoPreviewUrl={props.christmasPhotoPreview}
              photoBusy={props.christmasPhotoBusy}
              photoError={props.christmasPhotoError}
              onPhotoSelect={(file: File) => void props.selectChristmasPhoto(file)}
              onPhotoRemove={props.removeChristmasPhoto}
              qrSettings={<ReceivePaymentsSettings
                variant="christmas"
                draft={props.draft}
                pendingFiles={props.pendingPaymentFiles}
                onToggle={(enabled: any) => props.updatePaymentConfig({ enabled })}
                onChange={props.updatePaymentMethod}
                onFile={(method: any, file: any) => props.selectPaymentFile(method, file, { enable: true })}
                onRemove={props.removePaymentMethod}
              />}
            />;
        case "nfc-card": return <NfcCardPanel status={info.cardStatus} url={info.publicUrl} copied={info.copied} onCopy={info.onCopy} />;
        case "help-support": return <HelpPanel />;
        case "content": return null;
    }
}
const contentHelp = {
    "about-me": "Write a few friendly sentences about what you do. For example: “I’m a baker who makes custom cakes for birthdays.” This is optional.",
    projects: "Add a project, job, or achievement you are proud of. Give it a clear name, then add photos and details if you have them.",
    skills: "Add things you are good at, like “Hair coloring” or “Customer service.” You can also add certificates here.",
    certifications: "Add certificates or licenses you have earned. Include the title and who gave it to you.",
    "work-services": "Tell people what your business does and what they can buy or book. You can leave any part blank if it does not apply.",
    "resume-cv": "Upload a PDF of your résumé. It stays private until you choose to show it on your card.",
    booking: "Add a button that takes people to your booking page. You need the button name and a full web address, like https://example.com.",
    experience: "Add jobs, volunteer work, or other roles. Add the position, company, and dates; mark a role as current if you still do it.",
    highlights: "Share work or moments you want people to notice. A title is needed; a description or link is optional.",
    education: "Add a school, course, or training program. School, program, and start month are needed.",
    achievements: "Share an award or goal you reached. Add a title; date, description, and link are optional.",
    testimonials: "Share kind words from a customer, coworker, or teacher. Their name and what they said are needed.",
    products: "Show things you sell. Add a name; price, description, and shop link are optional.",
    "business-hours": "Add the days and times people can visit or call. Choose “Closed” for days you are not open.",
    location: "Add an address, a map link, or both. At least one is needed to show this section.",
    "gaming-ids": "Add the games you play so people can find you. The game name and your UID or player ID are needed; visitors can copy your UID with one tap.",
    reviews: "Visitors can rate you and leave feedback. Reviews appear only after you approve them, and up to 5 approved reviews are shown. Approve, reject, and delete take effect right away."
};
function ContentSection({ id, props }: any) {
    const help = id === "contact-me" ? "" : contentHelp[id as keyof typeof contentHelp] ?? (id.startsWith("custom-") ? "Write a short note for this section. You can also add links below." : "Add the details you want people to see on your card. You can change them later.");
    return <div className="owner-content-editor">
      {help ? <p className="owner-editor-help">{help}</p> : null}
      {renderContentEditor(id, props)}
    </div>;
}
function renderContentEditor(id: any, props: any) {
    const draft = props.draft;
    switch(id){
        case "about-me": return <label className="form-group">
              <span className="form-label">About you 
                <span className="field-requirement">Optional</span>
              </span>
              <textarea className="form-input min-h-32 text-[16px]" maxLength={240} value={draft.bio} placeholder="For example: I’m a baker who makes custom cakes for birthdays." onChange={(event) => props.updateDraft("bio", event.target.value)} />
              <span className="text-right text-sm text-text-muted">
                {draft.bio.length}
                /240
              </span>
            </label>;
        case "projects": return <PortfolioEditor
              items={draft.portfolio}
              newProject={props.newPortfolioProject}
              newFiles={props.newPortfolioProjectFiles}
              newPreviews={props.newPortfolioProjectPreviews}
              adding={props.addingPortfolioProject}
              onNewProjectChange={props.setNewPortfolioProject}
              onNewFilesChange={props.updateNewPortfolioProjectFiles}
              onToggleAdding={props.toggleAddingPortfolioProject}
              onAddProject={props.addPortfolioProject}
              onUpdateProject={props.updatePortfolioProject}
              onRemoveProject={props.removePortfolioProject}
              onAddImages={props.addPortfolioImages}
              onRemoveImage={props.removePortfolioImage}
              onReplaceImage={props.replacePortfolioImage}
              onAdjustImage={props.updatePortfolioImageAdjustment}
              onMoveProject={props.movePortfolioProject}
            />;
        case "reviews":
            return <ReviewsModeration sectionEnabled={draft.sectionsConfig.sections.some((section: { id: string; enabled: boolean }) => section.id === "reviews" && section.enabled)} />;
        case "gallery":
            return <GalleryEditor albums={draft.gallery} onChange={(gallery: any) => props.updateDraft("gallery", gallery)} onUploadingChange={props.onGalleryUploadingChange} onFailedUploadsChange={props.onGalleryFailedUploadsChange} />;
        case "skills":
            return <SkillsEditor focus="skills" skills={draft.skills} certifications={draft.certifications} onChangeSkills={(items: any) => props.updateDraft("skills", items)} onChangeCertifications={(items: any) => props.updateDraft("certifications", items)} />;
        case "certifications":
            return <SkillsEditor focus="certifications" skills={draft.skills} certifications={draft.certifications} onChangeSkills={(items: any) => props.updateDraft("skills", items)} onChangeCertifications={(items: any) => props.updateDraft("certifications", items)} />;
        case "work-services": return <BusinessServicesEditor
              name={draft.businessName}
              description={draft.businessDescription}
              logoUrl={draft.businessLogoUrl}
              website={draft.businessWebsite}
              services={draft.businessServices}
              links={draft.businessLinks}
              onNameChange={(value: any) => props.updateDraft("businessName", value)}
              onDescriptionChange={(value: any) => props.updateDraft("businessDescription", value)}
              onLogoChange={(value: any) => props.updateDraft("businessLogoUrl", value ?? "")}
              onLogoFileChange={props.setPendingBusinessLogoFile}
              onWebsiteChange={(value: any) => props.updateDraft("businessWebsite", value)}
              onServicesChange={(value: any) => props.updateDraft("businessServices", value)}
              onLinksChange={(value: any) => props.updateDraft("businessLinks", value)}
            />;
        case "resume-cv": return <ResumeEditor resume={draft.resume} pendingFile={props.pendingResumeFile} slug={props.profile.slug} onChange={(value: any) => props.updateDraft("resume", value)} onFileChange={props.setPendingResumeFile} />;
        case "booking": return <BookingEditor draft={draft} errors={props.errors} onToggle={() => props.setCtaEnabled(!draft.ctaEnabled)} onChange={props.updateCta} />;
        case "contact-me": return <ContactEditor draft={draft} errors={props.errors} onChange={props.updateDraft} />;
        case "experience":
        case "highlights":
        case "education":
        case "achievements":
        case "testimonials":
        case "products":
        case "business-hours":
        case "location":
        case "gaming-ids":
        default:
            return <SectionsEditor mode="content" selectedContentId={id} config={draft.sectionsConfig} content={draft.sectionContent} onConfigChange={(value: any) => props.updateDraft("sectionsConfig", value)} onContentChange={(value: any) => props.updateDraft("sectionContent", value)} />;
    }
}
function PrivacySecurityPanel({ draft, navigateTo, onLogout, contactExchangeEnabled, pendingPaymentFiles, onPaymentToggle, onPaymentMethodChange, onPaymentFile, onRemovePayment }: any) {
    return <section className="space-y-6" aria-label="Account and privacy">
      <GoogleAccountPanel />
      <ProfileViewsPanel />
      <ContactExchangeSettingsPanel initialEnabled={contactExchangeEnabled} />
      <ReceivePaymentsSettings draft={draft} pendingFiles={pendingPaymentFiles} onToggle={onPaymentToggle} onChange={onPaymentMethodChange} onFile={onPaymentFile} onRemove={onRemovePayment} />
      <div className="divide-y divide-border border-y border-border">
        <div className="flex items-center justify-between gap-4 py-4">
          <div>
            <h3 className="font-semibold">Résumé on your card</h3>
            <p className="mt-1 text-sm text-text-secondary">
              {draft.resume ? draft.resume.isPublic ? "People can view your résumé." : "Your résumé is private." : "No résumé uploaded yet."}
            </p>
          </div>
          <button type="button" className="btn btn-outline min-h-11 shrink-0" onClick={() => navigateTo("content", "resume-cv")}>
            Change résumé
          </button>
        </div>
        <div className="flex items-center justify-between gap-4 py-4">
          <div>
            <h3 className="font-semibold">Sections on your card</h3>
            <p className="mt-1 text-sm text-text-secondary">Hiding a section keeps its details saved.</p>
          </div>
          <button type="button" className="btn btn-outline min-h-11 shrink-0" onClick={() => navigateTo("content")}>
            Change sections
          </button>
        </div>
        <div className="flex items-center justify-between gap-4 py-4">
          <div>
            <h3 className="font-semibold">Editing access</h3>
            <p className="mt-1 text-sm text-text-secondary">Log out to stop editing on this device.</p>
          </div>
          <button type="button" onClick={() => void onLogout()} className="btn btn-quiet min-h-11 shrink-0">
            <LogOut aria-hidden="true" size={15} />
            Log out
          </button>
        </div>
      </div>
      <p className="text-sm text-text-muted">
        If you need to get back into your account, use a recovery link you trust. Never share it with anyone.
      </p>
    </section>;
}
function ReceivePaymentsSettings({ draft, pendingFiles, onToggle, onChange, onFile, onRemove, variant = "profile" }: any) {
    const christmas = variant === "christmas";
    const labels = { gcash: "GCash", maya: "Maya", "bank-transfer": "Bank Transfer", "qr-ph": "QR Ph" };
    const ids = [
        "gcash",
        "maya",
        "bank-transfer",
        "qr-ph"
    ];
    return <section className={`receive-payments${christmas ? " receive-payments--christmas" : ""}`} aria-labelledby="receive-payments-heading">
      <h2 id="receive-payments-heading" className="font-semibold">{christmas ? "QR codes for gifts" : "Receive Payments"}</h2>
      {christmas ? <p className="receive-payment-note">These are the same QR codes as Receive Payments in Account &amp; Privacy. Changes here update both.</p> : null}
      {christmas ? null : <div className="receive-payment-master">
        <div>
          <h3 className="font-medium">Accept payments</h3>
          <p>Let people send you money using your payment QR codes.</p>
        </div>
        <label className="sr-only" htmlFor="receive-payments-toggle">Accept payments</label>
        <input id="receive-payments-toggle" type="checkbox" checked={draft.receivePayments.enabled} onChange={(event) => onToggle(event.target.checked)} />
      </div>}
      <div className="receive-payment-rows">
        {ids.map((id) => {
                    const method = draft.receivePayments.methods.find((item: any) => item.method === id);
                    const pending = pendingFiles[id];
                    const preview = pending?.preview ?? method?.imageUrl;
                    return <div className="receive-payment-row" key={id}>
          {preview ? <img className="receive-payment-thumb" src={preview} alt={`${labels[id as keyof typeof labels]} QR preview`} /> : null}
          <div className="receive-payment-row-main">
            <div className="receive-payment-row-head">
              <strong>{labels[id as keyof typeof labels]}</strong>
              {method ? <label className="receive-payment-switch">
                <span className="sr-only">
                  Show {labels[id as keyof typeof labels]}
                  {" QR to visitors"}
                </span>
                <input type="checkbox" checked={method.enabled} onChange={(event) => onChange(id, { enabled: event.target.checked })} />
              </label> : <label className="btn btn-outline min-h-11 cursor-pointer px-3">
                Add QR
                <input
                  type="file"
                  accept="image/*,.heic,.heif,.avif"
                  className="sr-only"
                  onChange={(event) => {
                                                            onFile(id, event.currentTarget.files?.[0]);
                                                            event.currentTarget.value = "";
                                                        }}
                />
              </label>}
            </div>
            {method ? <>
              <small>{pending ? "Ready to upload when you save" : "QR code added"}</small>
              {id === "bank-transfer" ? <label className="receive-payment-bank">Bank name 
                <input className="form-input" maxLength={100} value={method.bankName ?? ""} onChange={(event) => onChange(id, { bankName: event.target.value })} placeholder="Optional" />
              </label> : null}
              <div className="receive-payment-actions">
                {method.storageKey ? <a href={method.imageUrl} target="_blank" rel="noreferrer" className="btn btn-quiet min-h-11">
                  View
                </a> : null}
                <label className="btn btn-quiet min-h-11 cursor-pointer">
                  Replace
                  <input
                    type="file"
                    accept="image/*,.heic,.heif,.avif"
                    className="sr-only"
                    onChange={(event) => {
                                                                    onFile(id, event.currentTarget.files?.[0]);
                                                                    event.currentTarget.value = "";
                                                                }}
                  />
                </label>
                <button type="button" className="btn btn-quiet min-h-11 text-danger" onClick={() => onRemove(id)}>
                  Remove
                </button>
              </div>
            </> : <small>No QR code added</small>}
          </div>
        </div>;
                })}
      </div>
      {christmas ? <p className="receive-payment-note">
        Only QR codes that are switched on are shown on your Christmas page. Anyone who opens it can view and save them. Tapbayan checks only that an image contains a readable QR code; it does not verify the payment provider or recipient.
      </p> : <p className="receive-payment-note">
        Upload your payment QR code or a screenshot from your phone. Only enabled QR codes will be visible to visitors. Anyone who visits your card can view and save your enabled payment QR codes. Disabling a QR prevents future access through Tapbayan but cannot remove copies visitors already saved. Tapbayan checks only that an image contains a readable QR code; it does not verify the payment provider or recipient.
      </p>}
    </section>;
}
function ContactExchangeSettingsPanel({ initialEnabled }: any) {
    const [enabled, setEnabled] = useState(initialEnabled);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState("");
    async function updateEnabled(nextValue: any) {
        if (saving) return;
        const previous = enabled;
        setEnabled(nextValue);
        setSaving(true);
        setMessage("");
        try {
            const response = await fetch("/api/owner/contact-exchange", { method: "PATCH", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ enabled: nextValue }) });
            const result = await response.json().catch(() => null);
            if (!response.ok || !result?.success) throw new Error(result?.error || "Contact Exchange could not be updated.");
        } catch (error) {
            setEnabled(previous);
            setMessage(error instanceof Error ? error.message : "Contact Exchange could not be updated.");
        } finally{
            setSaving(false);
        }
    }
    return <div className="border-y border-border py-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="font-semibold">Let people share their contact details</h3>
          <p className="mt-1 max-w-[55ch] text-sm text-text-secondary">
            Turn this off to hide the form on your card. Contacts you already received stay in your inbox. This switch saves right away.
          </p>
        </div>
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold text-text-primary">
          <span>Allow contact sharing</span>
          <input type="checkbox" checked={enabled} disabled={saving} onChange={(event) => void updateEnabled(event.target.checked)} className="h-5 w-5 accent-brand" />
        </label>
      </div>
      {saving ? <p role="status" className="mt-3 text-sm text-text-secondary">Saving this setting…</p> : null}
      {message ? <p role="status" className="mt-3 text-sm text-text-secondary">{message}</p> : null}
    </div>;
}
function ProfileViewsPanel() {
    const [totalViews, setTotalViews] = useState<any>(null);
    const [showViews, setShowViews] = useState(false);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState("");
    useEffect(() => {
        void fetch("/api/owner/profile/views", { credentials: "same-origin", cache: "no-store" }).then(async (response) => {
            const body = await response.json();
            if (!response.ok || !body.success) throw new Error("Profile view settings are unavailable.");
            setTotalViews(body.totalViews ?? 0);
            setShowViews(Boolean(body.showProfileViews));
        }).catch(() => setMessage("Profile view settings are temporarily unavailable."));
    }, []);
    async function setVisibility(showProfileViews: any) {
        if (saving) return;
        const previous = showViews;
        setShowViews(showProfileViews);
        setSaving(true);
        setMessage("");
        try {
            const response = await fetch("/api/owner/profile/views", { method: "PATCH", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ showProfileViews }) });
            const body = await response.json().catch(() => null);
            if (!response.ok || !body?.success) throw new Error(body?.error || "Profile view setting could not be saved.");
        } catch (error) {
            setShowViews(previous);
            setMessage(error instanceof Error ? error.message : "Profile view setting could not be saved.");
        } finally{
            setSaving(false);
        }
    }
    return <div className="border-y border-border py-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="font-semibold">Profile visits</h3>
          <p className="mt-1 text-sm text-text-secondary">
            {totalViews === null ? "Loading visit count…" : `${totalViews.toLocaleString()} visits`}
          </p>
          <p className="mt-1 text-xs leading-5 text-text-muted">
            Visits keep counting when the number is hidden. This switch saves right away.
          </p>
        </div>
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold text-text-primary">
          <span>Show visit count on my card</span>
          <input type="checkbox" checked={showViews} disabled={saving || totalViews === null} onChange={(event) => void setVisibility(event.target.checked)} className="h-5 w-5 accent-brand" />
        </label>
      </div>
      {message ? <p role="status" className="mt-3 text-sm text-text-secondary">{message}</p> : null}
    </div>;
}
function GoogleAccountPanel() {
    const [connected, setConnected] = useState<any>(null);
    const [canDisconnect, setCanDisconnect] = useState(false);
    const [googleEmail, setGoogleEmail] = useState<any>(null);
    const [message, setMessage] = useState("");
    // The route reports the link as `linked`, matching the google_owner_accounts
    // column; reading any other key here silently pins the panel to "not
    // connected" however the database actually looks.
    function applyAccount(body: { linked?: unknown; email?: unknown; canDisconnect?: unknown }) {
        setConnected(Boolean(body.linked));
        setGoogleEmail(body.email ?? null);
        setCanDisconnect(Boolean(body.canDisconnect));
    }
    useEffect(() => {
        // The OAuth callback redirects back carrying its outcome. "already-linked"
        // names a state the owner can clear themselves, so it earns its own
        // instruction rather than a generic failure. It is applied alongside the
        // status fetch so the panel never sets state straight from the effect.
        const outcome = new URLSearchParams(window.location.search).get("google");
        const outcomeMessage = outcome === "already-linked"
            ? "This card is already linked to a different Google account. Disconnect it first, then connect the new one."
            : outcome === "failed" ? "Google sign-in could not be completed. Please try again."
            : outcome === "cancelled" ? "Google sign-in was cancelled."
            : "";
        void fetch("/api/owner/google-account", { credentials: "same-origin", cache: "no-store" }).then((response) => response.json()).then((body) => {
            if (body.success) applyAccount(body);
            if (outcomeMessage) setMessage(outcomeMessage);
        }).catch(() => setMessage(outcomeMessage || "Google account status is temporarily unavailable."));
    }, []);
    async function disconnect() {
        if (!window.confirm("Disconnect Google from this card? A current private recovery link must remain available.")) return;
        const response = await fetch("/api/owner/google-account", { method: "DELETE", credentials: "same-origin", headers: { accept: "application/json" } });
        const body = await response.json().catch(() => null);
        if (!response.ok || !body?.success) {
            setMessage(body?.error || "Google could not be disconnected.");
            return;
        }
        // DELETE answers with the same shape as GET, so the panel re-renders from
        // the response instead of refetching and racing its own state.
        applyAccount(body);
        setMessage("Google account disconnected. You can reconnect it at any time.");
    }
    return <div className="border-y border-border py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold">Google sign-in</h3>
          <p className="mt-1 text-sm text-text-secondary">
            {connected === null ? "Checking your sign-in…" : connected ? "Google is connected." : "Google is not connected."}
          </p>
          {connected && googleEmail ? <p className="mt-1 text-sm font-semibold text-text-primary">{googleEmail}</p> : null}
        </div>
        {connected ? <div className="flex flex-wrap gap-2">
          {!googleEmail ? <GoogleLinkButton label="Update email" className="btn btn-secondary min-h-11" /> : null}
          {canDisconnect ? <button type="button" onClick={() => void disconnect()} className="btn btn-outline min-h-11">
            Disconnect Google
          </button> : null}
        </div> : <GoogleLinkButton label="Connect Google" className="btn btn-secondary min-h-11" />}
      </div>
      {connected ? <p className="mt-3 text-sm text-text-muted">
        Disconnecting only removes Google sign-in from this card. You can reconnect it at any time, and your other ways back into this account stay available.
      </p> : null}
      {message ? <p role="status" className="mt-3 text-sm text-text-secondary">{message}</p> : null}
    </div>;
}
function NfcCardPanel({ status, url, copied, onCopy }: any) {
    const label = status === "active" ? "Active" : status === "revoked" ? "Inactive" : "Not activated";
    return <section className="space-y-6" aria-label="Your card details">
      <p className="editor-section-note">
        When your card is active, someone can tap it with a phone to open this profile.
      </p>
      <div className="divide-y divide-border border-y border-border">
        <div className="flex items-center justify-between gap-4 py-4">
          <div>
            <h3 className="font-semibold">Card status</h3>
            <p className="mt-1 text-sm text-text-secondary">{label}</p>
          </div>
          <span className="owner-card-status">
            <span className="owner-status-dot" />
            {label}
          </span>
        </div>
        <div className="py-4">
          <h3 className="font-semibold">Your profile link</h3>
          <p className="mt-2 break-all font-mono text-sm text-text-secondary">{url}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn btn-outline min-h-11" onClick={onCopy}>
              {copied ? <Check key="copied" className="icon-swap" aria-hidden="true" size={15} /> : <Copy key="copy" aria-hidden="true" size={15} />}
              {copied ? "Link copied" : "Copy link"}
            </button>
            <Link href={url} target="_blank" rel="noopener noreferrer" className="btn btn-quiet min-h-11">
              Open your profile
              <ArrowUpRight aria-hidden="true" size={15} />
            </Link>
          </div>
        </div>
      </div>
    </section>;
}
function SavingOverlay({ appearance }: any) {
    return <div className="owner-saving-overlay" role="status" aria-live="polite" aria-busy="true">
      <span className="owner-saving-brand">
        <TapbayanLogo className="h-11 w-[58px]" appearance={appearance} alt="Tapbayan Cards" />
      </span>
      <span className="owner-saving-spinner" aria-hidden="true" />
      <span className="owner-saving-label">Saving changes...</span>
    </div>;
}
function HelpPanel() {
    const items = [
        [
            "Change your details",
            "Choose Profile to edit your name and your professional or student details. Choose Contact & Socials to update your phone, email, or social links."
        ],
        [
            "Choose what people see",
            "Open Content to show, hide, or move parts of your card. Hiding a part keeps its details saved."
        ],
        [
            "Add details to your card",
            "Open Content, choose a part of your card, then fill in the details. You can switch sections without losing your unsaved changes."
        ],
        [
            "See or share your profile",
            "Open Your Card to copy your profile link or see what other people see."
        ],
        [
            "Keep your account safe",
            "Only use a recovery link you requested. Do not share it with anyone."
        ]
    ];
    return <section aria-label="Help">
      <p className="editor-section-note">Quick answers for common tasks.</p>
      <div className="divide-y divide-border border-y border-border">
        {items.map(([title, body]) => <details className="owner-help-item" key={title}>
          <summary>{title}</summary>
          <p className="mt-3 text-sm leading-6 text-text-secondary">{body}</p>
        </details>)}
      </div>
    </section>;
}
