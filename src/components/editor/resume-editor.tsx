"use client";
import { Download, Eye, FileText, Trash2, Upload } from "lucide-react";
import { useState } from "react";
const MAX_RESUME_BYTES = 10 * 1024 * 1024;
export function isValidResumeFile(file: any) {
    return file.type === "application/pdf" && file.size > 0 && file.size <= MAX_RESUME_BYTES;
}
export function ResumeEditor({ resume, pendingFile, slug, onChange, onFileChange }: any) {
    const [error, setError] = useState("");
    const shownFileName = pendingFile instanceof File ? pendingFile.name : resume?.fileName;
    function selectFile(event: any) {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        if (!isValidResumeFile(file)) {
            setError("Choose a PDF file no larger than 10 MB.");
            return;
        }
        setError("");
        onFileChange(file);
        onChange({ storageKey: resume?.storageKey ?? "", fileName: file.name.slice(0, 180), title: resume?.title ?? "", isPublic: resume?.isPublic ?? false });
    }
    return <section className="resume-editor" aria-labelledby="resume-editor-title">
      <div>
        <h3 id="resume-editor-title" className="section-title text-text-primary">Résumé</h3>
        <p className="body-text mt-2 text-text-secondary">
          Choose a PDF up to 10 MB. It stays private unless you turn on “Show this résumé on your card.”
        </p>
      </div>
      <div className="resume-editor-file">
        <span className="resume-editor-icon"><FileText aria-hidden="true" size={22} /></span>
        <div className="min-w-0 flex-1">
          <p className="font-bold text-text-primary">{shownFileName || "No résumé uploaded"}</p>
          <p className="mt-1 text-sm text-text-secondary">
            {pendingFile instanceof File ? "Ready to upload when you save" : resume ? "Saved PDF" : "PDF · up to 10 MB"}
          </p>
        </div>
        <label className="btn btn-outline min-h-11 cursor-pointer">
          <Upload aria-hidden="true" size={15} />
          {resume || pendingFile ? "Replace" : "Upload"}
          <input type="file" accept="application/pdf,.pdf" className="sr-only" onChange={selectFile} />
        </label>
      </div>
      {shownFileName ? <div className="flex flex-wrap gap-2">
        {resume?.storageKey && !(pendingFile instanceof File) ? <>
          <a className="btn btn-quiet min-h-11" href={`/api/resume/card/${encodeURIComponent(slug)}`} target="_blank" rel="noopener noreferrer">
            <Eye aria-hidden="true" size={15} />
            View
          </a>
          <a className="btn btn-quiet min-h-11" href={`/api/resume/card/${encodeURIComponent(slug)}?download=1`}>
            <Download aria-hidden="true" size={15} />
            Download
          </a>
        </> : null}
        <button type="button" className="btn btn-quiet min-h-11 text-danger" onClick={() => { onChange(undefined); onFileChange(null); setError(""); }}>
          <Trash2 aria-hidden="true" size={15} />
          Remove résumé
        </button>
      </div> : null}
      {resume || pendingFile instanceof File ? <>
        <label className="form-group">
          <span className="form-label">Résumé title (optional)</span>
          <input className="form-input text-[16px]" maxLength={120} value={resume?.title ?? ""} onChange={(event) => onChange({ ...resume ?? { storageKey: "", fileName: shownFileName ?? "resume.pdf", isPublic: false }, title: event.target.value })} placeholder="Professional Résumé" />
        </label>
        <label className="resume-visibility">
          <input type="checkbox" checked={resume?.isPublic ?? false} onChange={(event) => onChange({ ...resume ?? { storageKey: "", fileName: shownFileName ?? "resume.pdf", title: "", isPublic: false }, isPublic: event.target.checked })} />
          <span>
            <strong>Show this résumé on your card</strong>
            <small>Anyone with your profile link can view or download this PDF.</small>
          </span>
        </label>
      </> : null}
      {error ? <p role="alert" className="text-sm font-semibold text-danger">{error}</p> : null}
    </section>;
}
