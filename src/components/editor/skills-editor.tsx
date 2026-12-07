"use client";
import { Plus, Trash2 } from "lucide-react";
import { moveSectionEntry } from "@/types/profile-sections";
import { ReorderButtons } from "@/components/editor/reorder-buttons";
export function SkillsEditor({ skills, certifications, onChangeSkills, onChangeCertifications, focus = "both" }: any) {
    return <div className="space-y-8">
      {focus !== "certifications" ? <section className="space-y-4" aria-labelledby="skills-heading">
        <div>
          <h3 id="skills-heading" className="section-title text-text-primary">Skills & expertise</h3>
          <p className="body-text mt-2 text-text-secondary">
            Add things you do well, like “Hair coloring” or “Customer service.” A skill name is needed.
          </p>
        </div>
        {!skills.length ? <p className="editor-empty-note">No skills yet. Add one to show people what you do best.</p> : null}
        {skills.map((skill: any, index: any) => <div className="grid gap-3 border-y border-border py-4 sm:grid-cols-2" key={`skill-${index}`}>
          <label className="form-group">
            <span className="form-label">Skill name 
              <span className="field-requirement">Required</span>
            </span>
            <input className="form-input text-[16px]" maxLength={80} value={skill.name} placeholder="e.g. Hair coloring" onChange={(event) => onChangeSkills(skills.map((entry: any, i: any) => i === index ? { ...entry, name: event.target.value } : entry))} />
          </label>
          <label className="form-group">
            <span className="form-label">Specialization 
              <span className="field-requirement">Optional</span>
            </span>
            <input className="form-input text-[16px]" maxLength={120} value={skill.specialization} placeholder="e.g. Natural-looking highlights" onChange={(event) => onChangeSkills(skills.map((entry: any, i: any) => i === index ? { ...entry, specialization: event.target.value } : entry))} />
          </label>
          <label className="form-group">
            <span className="form-label">Proficiency (optional)</span>
            <select className="form-input text-[16px]" value={skill.proficiency ?? ""} onChange={(event) => onChangeSkills(skills.map((entry: any, i: any) => i === index ? { ...entry, proficiency: event.target.value || undefined } : entry))}>
              <option value="">Not specified</option>
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
              <option value="expert">Expert</option>
            </select>
          </label>
          <div className="flex flex-wrap items-center gap-2 sm:self-end">
            <ReorderButtons label="skill" onMoveUp={() => onChangeSkills(moveSectionEntry(skills, index, -1))} onMoveDown={() => onChangeSkills(moveSectionEntry(skills, index, 1))} moveUpDisabled={index === 0} moveDownDisabled={index === skills.length - 1} />
            <button type="button" className="btn btn-quiet min-h-11 justify-self-start text-danger" onClick={() => onChangeSkills(skills.filter((_: any, i: any) => i !== index))}>
              <Trash2 aria-hidden="true" size={15} /> Remove skill
            </button>
          </div>
        </div>)}
        <button type="button" className="btn btn-outline min-h-11" disabled={skills.length >= 30} onClick={() => onChangeSkills([ ...skills, { name: "", specialization: "" } ])} >
          <Plus aria-hidden="true" size={16} /> Add a skill
        </button>
      </section> : null}
      {focus !== "skills" ? <section className="space-y-4" aria-labelledby="certifications-heading">
        <div>
          <h3 id="certifications-heading" className="section-title text-text-primary">Certifications</h3>
          <p className="body-text mt-2 text-text-secondary">
            Add credentials visitors may want to know about.
          </p>
        </div>
        {!certifications.length ? <p className="editor-empty-note">
          No certificates yet. Add one if you have a license, course certificate, or other credential.
        </p> : null}
        {certifications.map((certification: any, index: any) => <div className="grid gap-3 border-y border-border py-4 sm:grid-cols-2" key={`certification-${index}`}>
          <label className="form-group">
            <span className="form-label">Certificate name 
              <span className="field-requirement">Required</span>
            </span>
            <input className="form-input text-[16px]" maxLength={120} value={certification.title} placeholder="e.g. First Aid Certificate" onChange={(event) => onChangeCertifications(certifications.map((entry: any, i: any) => i === index ? { ...entry, title: event.target.value } : entry))} />
          </label>
          <label className="form-group">
            <span className="form-label">Who gave it to you 
              <span className="field-requirement">Required</span>
            </span>
            <input className="form-input text-[16px]" maxLength={120} value={certification.issuer} placeholder="e.g. Red Cross" onChange={(event) => onChangeCertifications(certifications.map((entry: any, i: any) => i === index ? { ...entry, issuer: event.target.value } : entry))} />
          </label>
          <label className="form-group">
            <span className="form-label">Year (optional)</span>
            <input className="form-input text-[16px]" type="number" min="1900" max={new Date().getFullYear() + 10} value={certification.year ?? ""} onChange={(event) => onChangeCertifications(certifications.map((entry: any, i: any) => i === index ? { ...entry, year: event.target.value ? Number(event.target.value) : undefined } : entry))} />
          </label>
          <div className="flex flex-wrap items-center gap-2 sm:self-end">
            <ReorderButtons label="certification" onMoveUp={() => onChangeCertifications(moveSectionEntry(certifications, index, -1))} onMoveDown={() => onChangeCertifications(moveSectionEntry(certifications, index, 1))} moveUpDisabled={index === 0} moveDownDisabled={index === certifications.length - 1} />
            <button type="button" className="btn btn-quiet min-h-11 justify-self-start text-danger" onClick={() => onChangeCertifications(certifications.filter((_: any, i: any) => i !== index))}>
              <Trash2 aria-hidden="true" size={15} /> Remove certification
            </button>
          </div>
        </div>)}
        <button type="button" className="btn btn-outline min-h-11" disabled={certifications.length >= 30} onClick={() => onChangeCertifications([ ...certifications, { title: "", issuer: "" } ])} >
          <Plus aria-hidden="true" size={16} /> Add a certification
        </button>
      </section> : null}
    </div>;
}
