import { ArrowUpRight } from "lucide-react";
import { isValidPublicCta } from "@/lib/profile-actions";
import { ProfileSectionHeading } from "@/components/profile/profile-section-navigation";
import type { ProfileCta } from "@/types/profile";

type BookingButtonProps = { cta?: ProfileCta | null; heading?: string; id?: string; icon?: string };
export function BookingButton({ cta, heading = "Booking", id = "booking", icon = "calendar" }: BookingButtonProps) {
    if (!isValidPublicCta(cta)) return null;
    const opensNewWindow = /^https?:/i.test(cta.url);
    return <section id={id} tabIndex={-1} className="public-profile-panel profile-booking-panel" aria-labelledby={`${id}-heading`}>
      <ProfileSectionHeading id={`${id}-heading`} icon={icon} title={heading} />
      <a href={cta.url} target={opensNewWindow ? "_blank" : undefined} rel={opensNewWindow ? "noopener noreferrer" : undefined} className="profile-booking-action">
        <span>{cta.label}</span>
        <ArrowUpRight aria-hidden="true" size={18} />
      </a>
    </section>;
}
