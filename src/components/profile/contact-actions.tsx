import { Mail, MessageCircle, Phone } from "lucide-react";
import { getContactActionDestinations } from "@/lib/profile-actions";
import { SaveContact } from "@/components/profile/save-contact";
import { ProfileSectionHeading } from "@/components/profile/profile-section-navigation";
import type { PublicProfile } from "@/types/profile";

type ContactActionsProps = {
  profile: PublicProfile;
  vcardUrl: string;
  vcardFilename: string;
  id?: string;
  showSaveContact?: boolean;
  heading?: string;
  icon?: string;
};
const actionMeta: Record<"call" | "sms" | "email", { label: string; Icon: typeof Phone }> = { call: { label: "Call", Icon: Phone }, sms: { label: "SMS", Icon: MessageCircle }, email: { label: "Email", Icon: Mail } };
export function ContactActions({ profile, vcardUrl, vcardFilename, id = "contact-me", showSaveContact = true, heading = "Contact Me", icon = "mail" }: ContactActionsProps) {
    const actions = getContactActionDestinations(profile, vcardUrl);
    const saveAction = actions.find((action) => action.kind === "save");
    const contactActions = actions.filter((action) => action.kind !== "save");
    return <section id={id} tabIndex={-1} className="public-profile-panel profile-contact-panel" aria-labelledby={`${id}-heading`}>
      <ProfileSectionHeading id={`${id}-heading`} icon={icon} title={heading} />
      {showSaveContact && saveAction ? <SaveContact href={saveAction.href} filename={vcardFilename} name={profile.name} /> : null}
      {contactActions.length ? <nav className={`profile-contact-links profile-contact-links--${contactActions.length}`} aria-label={`Contact ${profile.name}`}>
        {contactActions.map((action) => {
                    if (action.kind === "save") return null;
                    const { label, Icon } = actionMeta[action.kind];
                    return <a href={action.href} aria-label={`${label} ${profile.name}`} className="profile-contact-link" key={action.kind}>
          <Icon aria-hidden="true" size={17} />
          <span>{label}</span>
        </a>;
                })}
      </nav> : null}
    </section>;
}
