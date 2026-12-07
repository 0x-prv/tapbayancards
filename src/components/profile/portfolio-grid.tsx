"use client";
/* Portfolio media is served through the protected public media route. */ /* eslint-disable @next/next/no-img-element */ import { ArrowUpRight, BriefcaseBusiness, CalendarDays, ExternalLink, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { portfolioImages, primaryPortfolioImage, orderPortfolioItems } from "@/types/portfolio";
import { SwipeRail } from "@/components/profile/swipe-rail";
import { ProfileSectionHeading } from "@/components/profile/profile-section-navigation";
import { imageAdjustmentStyle } from "@/lib/image-adjustment-style";
import type { PortfolioItem } from "@/types/portfolio";

type PortfolioGridProps = { items: PortfolioItem[]; id?: string; heading?: string; icon?: string };
export function PortfolioGrid({ items, id = "projects", heading = "Portfolio & Highlights", icon = "folder" }: PortfolioGridProps) {
    const [category, setCategory] = useState("All");
    const [selected, setSelected] = useState<PortfolioItem | null>(null);
    const projects = useMemo(() => orderPortfolioItems(items.filter((item) => item.title.trim())), [
        items
    ]);
    const categories = useMemo(() => Array.from(new Set(projects.map((item) => item.category?.trim()).filter((value): value is string => Boolean(value)))), [
        projects
    ]);
    const visibleItems = projects.filter((item) => category === "All" || item.category?.trim() === category);
    const closeViewer = useCallback(() => setSelected(null), []);
    useEffect(() => {
        if (!selected) return;
        const closeOnEscape = (event: KeyboardEvent) => {
            if (event.key === "Escape") closeViewer();
        };
        document.addEventListener("keydown", closeOnEscape);
        return () => document.removeEventListener("keydown", closeOnEscape);
    }, [
        selected,
        closeViewer
    ]);
    if (!projects.length) return null;
    return <section id={id} tabIndex={-1} className="public-profile-panel profile-portfolio-panel" aria-labelledby={`${id}-heading`}>
      <ProfileSectionHeading id={`${id}-heading`} icon={icon} title={heading} action={<span className="profile-project-count"> {projects.length} {" "} {projects.length === 1 ? "item" : "items"} </span>} />
      {categories.length > 1 ? <div className="profile-category-filter" role="group" aria-label="Filter portfolio items">
        {[
                    "All",
                    ...categories
                ].map((option) => <button type="button" aria-pressed={category === option} onClick={() => setCategory(option)} className={`profile-category-chip ${category === option ? "is-active" : ""}`} key={option}>
          <span>{option}</span>
        </button>)}
      </div> : null}
      <SwipeRail label="Portfolio work samples. Use left and right arrow keys to browse." className="profile-project-rail">
        {visibleItems.map((item) => <ProjectCard item={item} onOpen={setSelected} key={item.id} />)}
      </SwipeRail>
      {!visibleItems.length ? <p className="profile-empty-filter">No items in this category.</p> : null}
      {selected ? <ProjectViewer project={selected} onClose={closeViewer} /> : null}
    </section>;
}
function ProjectCard({ item, onOpen }: { item: PortfolioItem; onOpen: (item: PortfolioItem) => void }) {
    const image = primaryPortfolioImage(item);
    const imageCount = portfolioImages(item).length;
    return <button type="button" onClick={() => onOpen(item)} className={`profile-project-card${image?.imageUrl ? " has-image" : " is-text-only"}`} aria-label={`View project: ${item.title}`}>
      {image?.imageUrl ? <span className="profile-project-cover">
        <img src={image.imageUrl} alt={image.alt ?? ""} width={960} height={720} loading="lazy" decoding="async" style={imageAdjustmentStyle(image.adjustment)} />
      </span> : null}
      <span className="profile-project-info">
        <span className="profile-project-meta-row">
          {item.featured ? <span className="profile-featured-label">Featured</span> : null}
          {item.category?.trim() ? <span className="profile-project-category" title={item.category}>{item.category}</span> : null}
        </span>
        <strong className="profile-project-title" title={item.title}>{item.title}</strong>
        {item.description?.trim() ? <span className="profile-project-description">{item.description}</span> : null}
        <span className="profile-project-metadata">
          {imageCount ? <span>
            {imageCount}
            {" "}
            {imageCount === 1 ? "photo" : "photos"}
          </span> : null}
          {item.projectDate ? <>
            <span aria-hidden="true">·</span>
            <span>{formatProjectDate(item.projectDate)}</span>
          </> : null}
          <span className="profile-project-open">View project 
            <ArrowUpRight aria-hidden="true" size={14} />
          </span>
        </span>
      </span>
    </button>;
}
function ProjectViewer({ project, onClose }: { project: PortfolioItem; onClose: () => void }) {
    const dialogRef = useRef<HTMLDivElement | null>(null);
    const closeRef = useRef<HTMLButtonElement | null>(null);
    const images = portfolioImages(project).filter((image) => Boolean(image.imageUrl));
    useEffect(() => {
        const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        closeRef.current?.focus();
        const trapFocus = (event: KeyboardEvent) => {
            if (event.key !== "Tab" || !dialogRef.current) return;
            const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex="0"]'));
            if (!focusable.length) return;
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
            }
        };
        document.addEventListener("keydown", trapFocus);
        return () => {
            document.removeEventListener("keydown", trapFocus);
            previousFocus?.focus();
        };
    }, []);
    return <div className="profile-viewer-backdrop" role="dialog" aria-modal="true" aria-labelledby="project-viewer-title" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={dialogRef} className="profile-viewer-panel">
        <div className="profile-viewer-header">
          <div className="profile-viewer-heading">
            {project.category?.trim() ? <p className="profile-project-category">{project.category}</p> : null}
            <h2 id="project-viewer-title" title={project.title}>{project.title}</h2>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} className="profile-viewer-close" aria-label="Close portfolio details">
            <X aria-hidden="true" size={20} />
          </button>
        </div>
        <div className="profile-viewer-content">
          {images.length ? <SwipeRail label={`${project.title} photos. Use left and right arrow keys to scroll.`} className="profile-viewer-gallery">
            {images.map((image) => <figure className="profile-viewer-image" key={image.id}>
              <img src={image.imageUrl} alt={image.alt ?? project.title} width={960} height={720} loading="lazy" decoding="async" style={imageAdjustmentStyle(image.adjustment)} />
            </figure>)}
          </SwipeRail> : null}
          {project.description?.trim() ? <p className="profile-viewer-description">{project.description}</p> : null}
          <div className="profile-viewer-actions">
            {project.projectDate ? <span className="profile-viewer-date">
              <CalendarDays aria-hidden="true" size={16} />
              {formatProjectDate(project.projectDate)}
            </span> : null}
            {project.externalUrl ? <a href={project.externalUrl} target="_blank" rel="noopener noreferrer" className="profile-viewer-link">Visit work 
              <ExternalLink aria-hidden="true" size={16} />
            </a> : null}
            {!images.length && !project.description?.trim() && !project.projectDate && !project.externalUrl ? <span className="profile-viewer-date">
              <BriefcaseBusiness aria-hidden="true" size={16} />
              {project.title}
            </span> : null}
          </div>
        </div>
      </div>
    </div>;
}
function formatProjectDate(value: string): string {
    const date = new Date(`${value}T00:00:00`);
    return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(undefined, { month: "short", year: "numeric" }).format(date);
}
