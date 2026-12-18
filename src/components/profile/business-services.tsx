import { ProfileSectionHeading } from "@/components/profile/profile-section-navigation";
function safeExternalUrl(value: any) {
    if (!value) return undefined;
    try {
        const url = new URL(value);
        return (url.protocol === "https:" || url.protocol === "http:") && url.hostname && !url.username && !url.password ? url.toString() : undefined;
    } catch  {
        return undefined;
    }
}
/* eslint-disable @next/next/no-img-element */ export function BusinessServices({ name, description, logoUrl, website, services = [], links = [], id, heading, icon = "building" }: any) {
    const offerings = services.filter((service: any) => service.title.trim());
    const businessLinks = links.flatMap((link: any) => {
        const href = safeExternalUrl(link.url);
        return href && link.label.trim() ? [
            { ...link, href }
        ] : [];
    });
    const websiteUrl = safeExternalUrl(website);
    const hasContent = Boolean(name?.trim() || description?.trim() || logoUrl || websiteUrl || offerings.length || businessLinks.length);
    if (!hasContent) return null;
    const headingId = id ? `${id}-heading` : "business-services-heading";
    return <section id={id} tabIndex={id ? -1 : undefined} className="public-profile-panel profile-business-panel" aria-labelledby={headingId}>
      <div className="profile-business-heading">
        {logoUrl ? <span className="profile-business-logo-frame"><img className="profile-business-logo" src={logoUrl} alt={name?.trim() ? `${name} logo` : "Business logo"} width={72} height={72} loading="lazy" decoding="async" /></span> : null}
        <div className="min-w-0">
          <ProfileSectionHeading id={headingId} icon={icon} title={heading || name?.trim() || "Business & Services"} />
          {name?.trim() && name.trim() !== heading?.trim() ? <p className="profile-business-name">{name}</p> : null}
          {description?.trim() ? <p className="profile-business-description">{description}</p> : null}
        </div>
      </div>
      {offerings.length ? <ul className="profile-business-services">
        {offerings.map((service: any, index: any) => <li className="profile-business-service" key={`${service.title}-${index}`}>
          <h3>{service.title}</h3>
          {service.description.trim() ? <p>{service.description}</p> : null}
          {service.price?.trim() ? <span className="profile-business-price">{service.price}</span> : null}
        </li>)}
      </ul> : null}
      {websiteUrl || businessLinks.length ? <nav className="profile-business-links" aria-label="Business links">
        {websiteUrl ? <a href={websiteUrl} target="_blank" rel="noopener noreferrer">Visit website</a> : null}
        {businessLinks.map((link: any, index: any) => <a href={link.href} target="_blank" rel="noopener noreferrer" key={`${link.href}-${index}`}>
          {link.label}
        </a>)}
      </nav> : null}
    </section>;
}
