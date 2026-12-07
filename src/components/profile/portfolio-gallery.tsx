"use client";

import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent, TouchEvent } from "react";
import { ChevronLeft, ChevronRight, ImageOff, X } from "lucide-react";
import type { PortfolioItem } from "@/types/portfolio";
import { getUniquePortfolioItems } from "@/lib/profile-presentation";

/* eslint-disable @next/next/no-img-element */
export function PortfolioGallery({ items }: { items: PortfolioItem[] }) {
  const projects = getUniquePortfolioItems(items);
  const imageProjects = projects.filter((project) => Boolean(project.imageUrl));
  const [activeImage, setActiveImage] = useState<number | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (activeImage === null) return;

    const priorOverflow = document.body.style.overflow;
    const priorFocus = document.activeElement;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") setActiveImage(null);
      if (event.key === "ArrowRight") {
        setActiveImage((index) =>
          index === null ? null : (index + 1) % imageProjects.length,
        );
      }
      if (event.key === "ArrowLeft") {
        setActiveImage((index) =>
          index === null
            ? null
            : (index - 1 + imageProjects.length) % imageProjects.length,
        );
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = priorOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      if (priorFocus instanceof HTMLElement) priorFocus.focus();
    };
  }, [activeImage, imageProjects.length]);

  if (projects.length === 0) return null;

  const selectedImage = activeImage === null ? null : imageProjects[activeImage];

  function moveImage(direction: -1 | 1) {
    setActiveImage((index) =>
      index === null
        ? null
        : (index + direction + imageProjects.length) % imageProjects.length,
    );
  }

  function handleTouchStart(event: TouchEvent<HTMLElement>) {
    touchStartX.current = event.changedTouches[0]?.clientX ?? null;
  }

  function handleTouchEnd(event: TouchEvent<HTMLElement>) {
    const start = touchStartX.current;
    const end = event.changedTouches[0]?.clientX;
    touchStartX.current = null;
    if (start === null || end === undefined || imageProjects.length < 2) return;
    const distance = end - start;
    if (Math.abs(distance) > 48) moveImage(distance < 0 ? 1 : -1);
  }

  function handleDialogKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Tab") return;
    const focusable = event.currentTarget.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  }

  return (
    <>
      <div className="profile-portfolio-grid">
        {projects.map((project) => {
          const imageIndex = imageProjects.findIndex(
            (candidate) => candidate.id === project.id,
          );

          return project.imageUrl ? (
            <article className="profile-project-card" key={project.id}>
              <button type="button" className="profile-project-image-button" onClick={() => setActiveImage(imageIndex)} aria-label={`View ${project.title}`}>
                <span className="profile-project-cover" data-image-error="false">
                  <span className="profile-project-fallback" aria-hidden="true">
                    <ImageOff size={22} />
                  </span>
                  <img src={project.imageUrl} alt={project.alt || project.title} loading="lazy" onError={(event) => { event.currentTarget.parentElement?.setAttribute( "data-image-error", "true", ); }} />
                </span>
                <span className="profile-project-title">{project.title}</span>
              </button>
            </article>
          ) : (
            <article className="profile-project-card profile-project-card--text" key={project.id}>
              <h3 className="profile-project-title">{project.title}</h3>
              {project.alt && project.alt !== project.title ? (
                <p className="profile-project-description">{project.alt}</p>
              ) : null}
            </article>
          );
        })}
      </div>

      {selectedImage ? (
        <div className="profile-image-viewer" role="dialog" aria-modal="true" aria-label={`${selectedImage.title} image viewer`} onKeyDown={handleDialogKeyDown} onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd} onClick={(event) => { if (event.target === event.currentTarget) setActiveImage(null); }}>
          <div className="profile-image-viewer-toolbar">
            <p className="profile-image-viewer-title">{selectedImage.title}</p>
            <button ref={closeButtonRef} type="button" className="profile-viewer-control" aria-label="Close image viewer" onClick={() => setActiveImage(null)}>
              <X size={21} />
            </button>
          </div>
          <div className="profile-image-viewer-stage">
            {imageProjects.length > 1 ? (
              <button type="button" className="profile-viewer-control profile-viewer-control--previous" aria-label="Previous project image" onClick={() => moveImage(-1)}>
                <ChevronLeft size={24} />
              </button>
            ) : null}
            <img src={selectedImage.imageUrl} alt={selectedImage.alt || selectedImage.title} className="profile-image-viewer-image" />
            {imageProjects.length > 1 ? (
              <button type="button" className="profile-viewer-control profile-viewer-control--next" aria-label="Next project image" onClick={() => moveImage(1)}>
                <ChevronRight size={24} />
              </button>
            ) : null}
          </div>
          {imageProjects.length > 1 ? (
            <p className="profile-image-viewer-count" aria-live="polite">
              {(activeImage ?? 0) + 1} of {imageProjects.length}
            </p>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
