/* eslint-disable @next/next/no-img-element */
import { ProfileAbout } from "@/components/profile/profile-about";
import { BookingButton } from "@/components/profile/booking-button";
import { BusinessServices } from "@/components/profile/business-services";
import { ContactActions } from "@/components/profile/contact-actions";
import { PortfolioGrid } from "@/components/profile/portfolio-grid";
import { ProfileResumeSection } from "@/components/profile/profile-resume";
import { SkillsExpertise } from "@/components/profile/skills-expertise";
import { ProfileSectionHeading } from "@/components/profile/profile-section-navigation";
import { SwipeRail } from "@/components/profile/swipe-rail";
import { SectionReveal } from "@/components/profile/section-reveal";
import { GamingIdsList } from "@/components/profile/gaming-ids";
import { ProfileReviews } from "@/components/profile/profile-reviews";
import type { GamingIdEntry } from "@/types/profile-sections";
import { getProfileNavigationSections, publicGamingIds } from "@/lib/profile-sections";
import { ChevronRight, Package } from "lucide-react";
function safeHttpUrl(value: any) {
    if (!value) return undefined;
    try {
        const url = new URL(value);
        return (url.protocol === "https:" || url.protocol === "http:") && Boolean(url.hostname) && !url.username && !url.password ? url.toString() : undefined;
    } catch  {
        return undefined;
    }
}
function DataSection({ section, children, action }: any) {
    const headingId = `${section.id}-heading`;
    return <section id={section.id} tabIndex={-1} className={`public-profile-panel profile-data-section profile-data-section--${section.type}`} aria-labelledby={headingId}>
      <ProfileSectionHeading id={headingId} icon={section.icon} title={section.label} action={action} />
      {children}
    </section>;
}
function RenderSection({ section, profile, vcardUrl, vcardFilename }: any) {
    const content = profile.sectionContent;
    switch(section.type){
        case "about-me": return <ProfileAbout id={section.id} heading={section.label} icon={section.icon} bio={profile.bio} key={section.id} />;
        case "projects": return <PortfolioGrid id={section.id} heading={section.label} icon={section.icon} items={profile.portfolio} key={section.id} />;
        case "gallery":
            {
                const photos = profile.galleryPreview ?? [];
                if (!photos.length) return null;
                return <DataSection section={section} key={section.id}>
                  <SwipeRail label={`${section.label}. Swipe horizontally to browse photos.`} className={`profile-gallery-preview profile-gallery-preview--${photos.length}${photos.length === 1 ? " profile-gallery-preview--single" : ""}`}>
                    {photos.map((photo: any) => <figure className="profile-gallery-preview-item" key={photo.id}>
                      <img src={photo.imageUrl} alt={photo.caption || `${section.label} photo`} loading="lazy" decoding="async" width={photo.width} height={photo.height} />
                      {photo.caption ? <figcaption>{photo.caption}</figcaption> : null}
                    </figure>)}
                  </SwipeRail>
                </DataSection>;
            }
        case "skills": return <SkillsExpertise id={section.id} heading={section.label} icon={section.icon} skills={profile.skills} mode="skills" key={section.id} />;
        case "work-services":
            return <BusinessServices id={section.id} heading={section.label} icon={section.icon} name={profile.businessName} description={profile.businessDescription} logoUrl={profile.businessLogoUrl} website={profile.businessWebsite} services={profile.businessServices} links={profile.businessLinks} key={section.id} />;
        case "certifications": return <SkillsExpertise id={section.id} heading={section.label} icon={section.icon} certifications={profile.certifications} mode="certifications" key={section.id} />;
        case "resume-cv": return <ProfileResumeSection id={section.id} heading={section.label} icon={section.icon} resume={profile.resume} slug={profile.slug} key={section.id} />;
        case "booking": return <BookingButton id={section.id} heading={section.label} icon={section.icon} cta={profile.cta} key={section.id} />;
        case "contact-me": return <ContactActions id={section.id} heading={section.label} icon={section.icon} profile={profile} vcardUrl={vcardUrl} vcardFilename={vcardFilename} showSaveContact={false} key={section.id} />;
        case "experience":
            {
                const entries = content?.experience.filter((item: any) => item.position.trim() || item.company.trim() || item.description.trim()) ?? [];
                return <DataSection section={section} key={section.id}>
                  <ol className="profile-data-list profile-timeline">
                    {entries.map((item: any) => <li key={item.id}>
                      <h3>{item.position || item.company}</h3>
                      <p className="profile-data-meta">
                        {[
                                            item.company,
                                            `${item.startDate} – ${item.current ? "Present" : item.endDate ?? ""}`
                                        ].filter(Boolean).join(" · ")}
                      </p>
                      {item.description.trim() ? <p>{item.description}</p> : null}
                    </li>)}
                  </ol>
                </DataSection>;
            }
        case "education":
            {
                const entries = content?.education.filter((item: any) => item.program.trim() || item.school.trim() || item.description.trim()) ?? [];
                return <DataSection section={section} key={section.id}>
                  <ol className="profile-data-list profile-timeline">
                    {entries.map((item: any) => <li key={item.id}>
                      <h3>{item.program || item.school}</h3>
                      <p className="profile-data-meta">
                        {[
                                            item.school,
                                            `${item.startDate}${item.endDate ? ` – ${item.endDate}` : ""}`
                                        ].filter(Boolean).join(" · ")}
                      </p>
                      {item.description.trim() ? <p>{item.description}</p> : null}
                    </li>)}
                  </ol>
                </DataSection>;
            }
        case "highlights":
            {
                const entries = content?.highlights.filter((item: any) => item.title.trim() || item.description.trim() || safeHttpUrl(item.url)) ?? [];
                return <DataSection section={section} key={section.id}>
                  <SwipeRail label={`${section.label}. Swipe horizontally to browse.`} className="profile-editorial-rail profile-highlights-rail">
                    {entries.map((item: any) => {
                            const href = safeHttpUrl(item.url);
                            return <article className="profile-editorial-card profile-highlight-card" key={item.id}>
                      {item.title.trim() ? <h3>{item.title}</h3> : null}
                      {item.description.trim() ? <p>{item.description}</p> : null}
                      {href ? <a href={href} target="_blank" rel="noopener noreferrer">Learn more</a> : null}
                    </article>;
                        })}
                  </SwipeRail>
                </DataSection>;
            }
        case "achievements":
            {
                const entries = content?.achievements.filter((item: any) => item.title.trim() || item.description.trim()) ?? [];
                return <DataSection section={section} key={section.id}>
                  <ul className="profile-bento-grid profile-achievement-grid">
                    {entries.map((item: any) => {
                            const href = safeHttpUrl(item.url);
                            return <li className="profile-editorial-card" key={item.id}>
                      {item.title.trim() ? <h3>{item.title}</h3> : null}
                      {item.date ? <p className="profile-data-meta">{item.date}</p> : null}
                      {item.description.trim() ? <p>{item.description}</p> : null}
                      {href ? <a href={href} target="_blank" rel="noopener noreferrer">Learn more</a> : null}
                    </li>;
                        })}
                  </ul>
                </DataSection>;
            }
        case "testimonials":
            {
                const entries = content?.testimonials.filter((item: any) => item.name.trim() && item.text.trim()) ?? [];
                return <DataSection section={section} key={section.id}>
                  <SwipeRail label={`${section.label}. Swipe horizontally to browse.`} className="profile-editorial-rail profile-testimonial-rail">
                    {entries.map((item: any) => <figure className="profile-editorial-card profile-testimonial-card" key={item.id}>
                      <blockquote>{item.text}</blockquote>
                      <figcaption>
                        {item.name}
                        {item.relationship.trim() ? <span>
                           · {item.relationship}
                        </span> : null}
                      </figcaption>
                    </figure>)}
                  </SwipeRail>
                </DataSection>;
            }
        case "products":
            {
                const entries = content?.products.filter((item: any) => item.name.trim()) ?? [];
                return <DataSection section={section} key={section.id}>
                  <ul className="profile-bento-grid profile-product-grid">
                    {entries.map((item: any) => {
                            const href = safeHttpUrl(item.url);
                            return <li className="profile-product-row" key={item.id}>
                      <span className="profile-product-icon"><Package aria-hidden="true" size={17} /></span>
                      <div className="profile-product-copy">
                        <h3>{item.name}</h3>
                        {item.price?.trim() ? <p className="profile-product-price">{item.price}</p> : null}
                        {item.description.trim() ? <p>{item.description}</p> : null}
                      </div>
                      {href ? <a className="profile-product-action" href={href} target="_blank" rel="noopener noreferrer">
                        View
                        <ChevronRight aria-hidden="true" size={15} />
                      </a> : null}
                    </li>;
                        })}
                  </ul>
                </DataSection>;
            }
        case "business-hours":
            {
                const days = content?.businessHours.filter((day: any) => day.closed || Boolean(day.opens && day.closes)) ?? [];
                if (!days.length) return null;
                return <DataSection section={section} key={section.id}>
                  <dl className="profile-hours-list">
                    {days.map((day: any) => <div key={day.day}>
                      <dt>{day.day[0].toUpperCase() + day.day.slice(1)}</dt>
                      <dd>{day.closed ? "Closed" : `${day.opens} – ${day.closes}`}</dd>
                    </div>)}
                  </dl>
                </DataSection>;
            }
        case "location":
            {
                const location = content?.location;
                const mapUrl = safeHttpUrl(location?.mapUrl);
                return <DataSection section={section} key={section.id}>
                  {location?.address.trim() ? <address className="profile-location-address">{location.address}</address> : null}
                  {mapUrl ? <a className="profile-data-link" href={mapUrl} target="_blank" rel="noopener noreferrer">
                    Open directions
                  </a> : null}
                </DataSection>;
            }
        case "gaming-ids":
            {
                const entries = publicGamingIds<GamingIdEntry>(content?.gamingIds);
                if (!entries.length) return null;
                return <DataSection section={section} key={section.id}>
                  <GamingIdsList entries={entries} />
                </DataSection>;
            }
        case "reviews":
            return <DataSection section={section} key={section.id}>
                  <ProfileReviews data={profile.reviews} slug={profile.slug} ownerName={profile.name} />
                </DataSection>;
        case "custom":
            {
                const custom = content?.customSections.find((item: any) => item.id === section.id);
                if (!custom) return null;
                const links = custom.links.flatMap((link: any) => {
                    const href = safeHttpUrl(link.url);
                    return href && link.label.trim() ? [
                        { ...link, href }
                    ] : [];
                });
                return <DataSection section={section} key={section.id}>
                  {custom.text.trim() ? <p className="profile-about-copy">{custom.text}</p> : null}
                  {links.length ? <ul className="profile-custom-links">
                    {links.map((link: any) => <li key={link.href}>
                      <a href={link.href} target="_blank" rel="noopener noreferrer">{link.label}</a>
                    </li>)}
                  </ul> : null}
                </DataSection>;
            }
    }
}
export function ProfileSectionContent({ profile, vcardUrl, vcardFilename, sectionId }: any) {
    const sections = getProfileNavigationSections(profile);
    const selectedSections = sectionId ? sections.filter((section) => section.id === sectionId) : sections;
    return <div className="profile-content-sections">
      {!sectionId && selectedSections.length ? <h2 className="profile-explore-heading">Explore</h2> : null}
      {selectedSections.map((section) => <SectionReveal key={section.id}>
        <RenderSection section={section} profile={profile} vcardUrl={vcardUrl} vcardFilename={vcardFilename} />
      </SectionReveal>)}
    </div>;
}
