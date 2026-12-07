import { LegalPage } from "@/components/legal/legal-page";

export const metadata = { title: "Terms of Service" };

export default function TermsPage() {
  return <LegalPage title="Terms of Service" intro="This draft outlines the topics the Tapbayan Cards terms should cover. It is not a contract or legal advice; a qualified reviewer must replace the placeholders and approve the final terms." sections={[
    { heading: "Using the service", children: <p>Define eligibility, account responsibilities, acceptable use, and the rules for creating and sharing a digital card.</p> },
    { heading: "User content", children: <p>Explain ownership and permissions for profile information, links, photos, and portfolio content, including the process for reporting misuse.</p> },
    { heading: "Availability and changes", children: <p>Describe service availability, maintenance, feature changes, and any limitations that apply to NFC hardware or third-party services.</p> },
    { heading: "Suspension and termination", children: <p>Document when access may be limited or ended, how data is handled afterward, and any appeal or support process.</p> },
    { heading: "Contact and governing terms", children: <p>Replace this placeholder with the approved legal entity, support contact, governing jurisdiction, effective date, and dispute process.</p> },
  ]} />;
}
