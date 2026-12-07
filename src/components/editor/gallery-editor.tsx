"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ImagePlus, MoreHorizontal, Plus, Trash2 } from "lucide-react";
import { GALLERY_MAX_ALBUMS, GALLERY_MAX_BATCH, GALLERY_MAX_PHOTOS } from "@/types/gallery";
import { normalizeGalleryImage } from "@/lib/gallery-image-client";
import { getGalleryUploadBlockers, hasGalleryUploadsInProgress } from "@/lib/gallery-upload-state";
export function GalleryEditor({ albums, onChange, onUploadingChange, onFailedUploadsChange }: any) {
    const [activeAlbum, setActiveAlbum] = useState<any>(null);
    const [jobs, setJobs] = useState<any[]>([]);
    const [notice, setNotice] = useState("");
    const picker = useRef<any>(null);
    const albumsRef = useRef(albums);
    useEffect(() => {
        albumsRef.current = albums;
    }, [
        albums
    ]);
    useEffect(() => {
        const summaries = jobs.map((job) => ({ fileName: job.file.name, state: job.state }));
        onUploadingChange(hasGalleryUploadsInProgress(summaries));
        onFailedUploadsChange(getGalleryUploadBlockers(summaries));
    }, [
        jobs,
        onUploadingChange,
        onFailedUploadsChange
    ]);
    const totalPhotos = albums.reduce((total: any, album: any) => total + album.photos.length, 0);
    const canAddPhotos = Math.max(0, GALLERY_MAX_PHOTOS - totalPhotos);
    const updateAlbum = (id: any, update: any) => {
        const next = albumsRef.current.map((album: any) => album.id === id ? update(album) : album);
        albumsRef.current = next;
        onChange(next);
    };
    const moveAlbum = (id: any, direction: any) => {
        const index = albums.findIndex((album: any) => album.id === id);
        const target = index + direction;
        if (target < 0 || target >= albums.length) return;
        const next = [
            ...albums
        ];
        [next[index], next[target]] = [
            next[target],
            next[index]
        ];
        const reordered = next.map((album, order) => ({ ...album, sortOrder: order }));
        albumsRef.current = reordered;
        onChange(reordered);
    };
    const createAlbum = () => {
        if (albums.length >= GALLERY_MAX_ALBUMS) return;
        const album = {
            id: crypto.randomUUID(),
            title: `Album ${albums.length + 1}`,
            description: "",
            sortOrder: albums.length,
            coverPhotoId: null,
            photos: []
        };
        const next = [
            ...albumsRef.current,
            album
        ];
        albumsRef.current = next;
        onChange(next);
        setActiveAlbum(album.id);
    };
    async function upload(job: any) {
        setJobs((current) => current.map((item) => item.file === job.file && item.batchId === job.batchId && item.index === job.index ? { ...item, state: "uploading", percent: 5, error: undefined } : item));
        try {
            const file = await normalizeGalleryImage(job.file);
            setJobs((current) => current.map((item) => item.file === job.file && item.batchId === job.batchId && item.index === job.index ? { ...item, percent: 35 } : item));
            const form = new FormData();
            form.append("file", file);
            form.append("kind", "gallery");
            form.append("batchId", job.batchId);
            form.append("photoCount", String(job.photoCount));
            form.append("itemIndex", String(job.index));
            const result = await new Promise((resolve, reject) => {
                const request = new XMLHttpRequest();
                request.open("POST", "/api/upload");
                request.withCredentials = true;
                request.upload.onprogress = (event) => {
                    const percent = event.lengthComputable ? Math.round(35 + 65 * event.loaded / event.total) : 60;
                    setJobs((current) => current.map((item) => item.file === job.file && item.batchId === job.batchId && item.index === job.index ? { ...item, percent } : item));
                };
                request.onload = () => {
                    try {
                        const body = JSON.parse(request.responseText);
                        if (request.status < 200 || request.status >= 300 || !body.success) reject(new Error(body.error || "Your upload was interrupted. Please try again."));
                        else resolve(body);
                    } catch  {
                        reject(new Error("Your upload was interrupted. Please try again."));
                    }
                };
                request.onerror = () => reject(new Error("Your upload was interrupted. Please try again."));
                request.onabort = () => reject(new Error("Your upload was interrupted. Please try again."));
                request.send(form);
            });
            if (!(result as any).storageKey || !(result as any).imageUrl) throw new Error("Your upload was interrupted. Please try again.");
            const photo = { id: crypto.randomUUID(), storageKey: (result as any).storageKey, imageUrl: (result as any).imageUrl, caption: "", sortOrder: albums.find((album: any) => album.id === activeAlbum)?.photos.length ?? 0, width: (result as any).width ?? 1, height: (result as any).height ?? 1, staged: true };
            updateAlbum(activeAlbum, (album: any) => ({ ...album, photos: [...album.photos, { ...photo, sortOrder: album.photos.length }], coverPhotoId: album.coverPhotoId ?? photo.id }));
            setJobs((current) => current.map((item) => item.file === job.file && item.batchId === job.batchId && item.index === job.index ? { ...item, state: "uploaded", percent: 100, error: undefined } : item));
            return true;
        } catch (error) {
            const message = error instanceof Error ? error.message : "This image could not be processed. Please try another screenshot.";
            setJobs((current) => current.map((item) => item.file === job.file && item.batchId === job.batchId && item.index === job.index ? { ...item, state: "failed", percent: 0, error: message } : item));
            return false;
        }
    }
    async function retry(job: any) {
        if (jobs.some((item) => item.state === "pending" || item.state === "uploading")) return;
        onUploadingChange(true);
        const succeeded = await upload(job);
        const remainingFailed = jobs.filter((item) => item.batchId !== job.batchId || item.index !== job.index).filter((item) => item.state === "failed").map((item) => item.file.name);
        onFailedUploadsChange(succeeded ? remainingFailed : [
            ...remainingFailed,
            job.file.name
        ]);
        onUploadingChange(false);
    }
    async function addFiles(files: any) {
        if (!files?.length || !activeAlbum || canAddPhotos <= 0) return;
        if (files.length > GALLERY_MAX_BATCH) setNotice("You can upload up to 20 photos per batch. The first 20 are selected for this upload.");
        else if (files.length > canAddPhotos) setNotice(`Only ${canAddPhotos} photo slots are available. This batch will use those remaining slots.`);
        else setNotice("");
        const chosen = Array.from(files).slice(0, Math.min(GALLERY_MAX_BATCH, canAddPhotos));
        const batchId = crypto.randomUUID();
        const nextJobs = chosen.map((file, index) => ({ file, batchId, photoCount: chosen.length, index, percent: 0, state: "pending" }));
        setJobs((current) => [
                ...current,
                ...nextJobs
            ]);
        onUploadingChange(true);
        let cursor = 0;
        const failedNames: any[] = [];
        await Promise.all(Array.from({ length: Math.min(1, nextJobs.length) }, async () => {
            while(cursor < nextJobs.length){
                const job = nextJobs[cursor++];
                if (!await upload(job)) failedNames.push((job as any).file.name);
            }
        }));
        onFailedUploadsChange(failedNames);
        onUploadingChange(false);
        if (picker.current) picker.current.value = "";
    }
    function removeFailedJob(job: any) {
        const next = jobs.filter((item) => !(item.batchId === job.batchId && item.index === job.index));
        setJobs(next);
        onFailedUploadsChange(getGalleryUploadBlockers(next.map((item) => ({ fileName: item.file.name, state: item.state }))));
    }
    async function removePhoto(album: any, photo: any) {
        if (!window.confirm("Remove this photo from the album? It will disappear from your public Gallery after you save.")) return;
        if (photo.staged) await fetch("/api/upload", { method: "DELETE", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ storageKey: photo.storageKey }) }).catch(() => undefined);
        updateAlbum(album.id, (current: any) => ({ ...current, photos: current.photos.filter((item: any) => item.id !== photo.id), coverPhotoId: current.coverPhotoId === photo.id ? null : current.coverPhotoId }));
    }
    function deleteAlbum(album: any) {
        if (!window.confirm("Delete this album and all its photos? This takes effect after Save Changes.")) return;
        for (const photo of album.photos)if (photo.staged) void fetch("/api/upload", { method: "DELETE", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ storageKey: photo.storageKey }) });
        const next = albumsRef.current.filter((item: any) => item.id !== album.id).map((item: any, order: any) => ({ ...item, sortOrder: order }));
        albumsRef.current = next;
        onChange(next);
        setActiveAlbum(null);
    }
    const selected = albums.find((album: any) => album.id === activeAlbum);
    return <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-text-secondary">
          {totalPhotos}
           / {GALLERY_MAX_PHOTOS}
           photos · {albums.length}
           / {GALLERY_MAX_ALBUMS}
          {" albums"}
        </p>
        <button type="button" onClick={createAlbum} disabled={albums.length >= GALLERY_MAX_ALBUMS} className="btn btn-primary min-h-11" >
          <Plus size={16} /> Create Album
        </button>
      </div>
      {selected ? <div className="space-y-5">
        <button type="button" disabled={jobs.some((job) => job.state === "pending" || job.state === "uploading" || job.state === "failed")} className="text-sm font-semibold text-accent disabled:opacity-40" onClick={() => setActiveAlbum(null)}>
          ← My Albums
        </button>
        <label className="form-group">
          <span className="form-label">Album name</span>
          <input className="form-input" maxLength={80} value={selected.title} onChange={(event) => updateAlbum(selected.id, (album: any) => ({ ...album, title: event.target.value }))} />
        </label>
        <label className="form-group">
          <span className="form-label">Description 
            <span className="field-requirement">Optional</span>
          </span>
          <textarea className="form-input min-h-20" maxLength={1000} value={selected.description} onChange={(event) => updateAlbum(selected.id, (album: any) => ({ ...album, description: event.target.value }))} />
        </label>
        <input
          ref={picker}
          type="file"
          accept="image/*,.heic,.heif,.avif,.bmp,.gif"
          multiple
          className="sr-only"
          onChange={(event) => void addFiles(event.currentTarget.files)}
        />
        <button type="button" disabled={!canAddPhotos || jobs.some((job) => job.state === "pending" || job.state === "uploading" || job.state === "failed")} className="btn btn-outline min-h-12" onClick={() => picker.current?.click()}>
          <ImagePlus size={17} /> Add photos 
          <span className="text-xs text-text-muted">
            Up to {Math.min(20, canAddPhotos)}
            {" per batch"}
          </span>
        </button>
        {notice ? <p role="status" className="text-sm text-text-secondary">{notice}</p> : null}
        {jobs.map((job) => <div className="rounded-xl border border-border p-3 text-sm" key={`${job.batchId}-${job.index}`}>
          <div className="flex items-center justify-between gap-3">
            <span className="truncate">{job.file.name}</span>
            {job.state === "failed" ? <span className="flex gap-3">
              <button type="button" disabled={jobs.some((item) => item.state === "pending" || item.state === "uploading")} className="manage-text-action disabled:opacity-50" onClick={() => void retry(job)}>
                Retry
              </button>
              <button type="button" className="manage-text-action is-destructive" onClick={() => removeFailedJob(job)}>
                Remove
              </button>
            </span> : <span>{job.state === "uploaded" ? "Uploaded" : `${job.percent}%`}</span>}
          </div>
          {job.error ? <p role="alert" className="mt-1 text-danger">
            {job.file.name}
            : {job.error}
          </p> : job.state !== "uploaded" ? <progress className="mt-2 h-1 w-full accent-emerald-700" max={100} value={job.percent} /> : null}
        </div>)}
        {selected.photos.length ? <div className="grid grid-cols-2 gap-3">
          {selected.photos.map((photo: any, index: any) => <div className="overflow-hidden rounded-xl border border-border" key={photo.id}>
            <img src={photo.imageUrl} alt={photo.caption || selected.title} className="aspect-[4/5] w-full object-cover" loading="lazy" />
            <div className="space-y-2 p-2">
              <input className="form-input min-h-10" maxLength={240} aria-label="Photo caption" placeholder="Add a caption" value={photo.caption} onChange={(event) => updateAlbum(selected.id, (album: any) => ({ ...album, photos: album.photos.map((item: any) => item.id === photo.id ? { ...item, caption: event.target.value } : item) }))} />
              <div className="flex items-center justify-between">
                <button type="button" className="manage-text-action" onClick={() => updateAlbum(selected.id, (album: any) => ({ ...album, coverPhotoId: photo.id }))}>
                  {selected.coverPhotoId === photo.id ? "Album cover" : "Set cover"}
                </button>
                <span className="flex gap-2">
                  <button aria-label="Move photo up" type="button" disabled={!index} className="manage-icon-button disabled:opacity-30" onClick={() => updateAlbum(selected.id, (album: any) => { const items = [ ...album.photos ]; [items[index - 1], items[index]] = [ items[index], items[index - 1] ]; return { ...album, photos: items.map((item, order) => ({ ...item, sortOrder: order })) }; })}>
                    <ArrowUp size={15} />
                  </button>
                  <button
                    aria-label="Move photo down"
                    type="button"
                    disabled={index === selected.photos.length - 1}
                    className="manage-icon-button disabled:opacity-30"
                    onClick={() => updateAlbum(selected.id, (album: any) => {
                                                                        const items = [
                                                                            ...album.photos
                                                                        ];
                                                                        [items[index], items[index + 1]] = [
                                                                            items[index + 1],
                                                                            items[index]
                                                                        ];
                                                                        return { ...album, photos: items.map((item, order) => ({ ...item, sortOrder: order })) };
                                                                    })}
                  >
                    <ArrowDown size={15} />
                  </button>
                  <button aria-label="Remove photo" type="button" className="manage-icon-button text-danger" onClick={() => void removePhoto(selected, photo)}>
                    <Trash2 size={15} />
                  </button>
                </span>
              </div>
            </div>
          </div>)}
        </div> : <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-text-secondary">
          Photos in this album will appear here.
        </div>}
        <button type="button" disabled={jobs.some((job) => job.state === "pending" || job.state === "uploading" || job.state === "failed")} className="manage-text-action is-destructive disabled:opacity-40" onClick={() => deleteAlbum(selected)}>
          Delete album
        </button>
      </div> : <div>
        <h3 className="mb-3 text-base font-semibold">My Albums</h3>
        {albums.length ? <ul className="divide-y divide-border">
          {albums.map((album: any, index: any) => <li className="flex items-center gap-3 py-3" key={album.id}>
            <button type="button" onClick={() => setActiveAlbum(album.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
              <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-surface-muted">
                {album.photos.find((photo: any) => photo.id === album.coverPhotoId) ?? album.photos[0] ? <img src={(album.photos.find((photo: any) => photo.id === album.coverPhotoId) ?? album.photos[0]).imageUrl} alt="" className="h-full w-full object-cover" loading="lazy" /> : null}
              </div>
              <span className="min-w-0">
                <strong className="block truncate">{album.title}</strong>
                <span className="text-sm text-text-secondary">
                  {album.photos.length}
                  {" photos"}
                </span>
              </span>
            </button>
            <button type="button" aria-label="Move album up" className="manage-icon-button disabled:opacity-30" disabled={!index} onClick={() => moveAlbum(album.id, -1)}>
              <ArrowUp size={16} />
            </button>
            <button type="button" aria-label="Move album down" className="manage-icon-button disabled:opacity-30" disabled={index === albums.length - 1} onClick={() => moveAlbum(album.id, 1)}>
              <ArrowDown size={16} />
            </button>
            <details className="relative">
              <summary aria-label={`${album.title} more options`} className="manage-icon-button list-none cursor-pointer [&::-webkit-details-marker]:hidden">
                <MoreHorizontal size={17} />
              </summary>
              <div className="absolute right-0 z-20 min-w-36 rounded-xl border border-border bg-surface p-1 shadow-lg">
                <button type="button" className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-surface-muted" onClick={() => setActiveAlbum(album.id)}>
                  Edit album
                </button>
                <button type="button" className="block w-full rounded-lg px-3 py-2 text-left text-sm text-danger hover:bg-surface-muted" onClick={() => deleteAlbum(album)}>
                  Delete album
                </button>
              </div>
            </details>
          </li>)}
        </ul> : <div className="rounded-2xl border border-dashed border-border p-8 text-center">
          <p className="text-sm text-text-secondary">Create your first album to start sharing your work.</p>
        </div>}
      </div>}
    </div>;
}
