import { LegalPage } from "@/components/legal/legal-page";

export const metadata = { title: "Privacy Policy" };

export default function PrivacyPage() {
  return <LegalPage title="Privacy Policy" intro="This draft explains the information Tapbayan Cards may handle when people view, edit, or share a digital card. It is not legal advice and must be reviewed against the actual business, vendors, and data flows." sections={[
    { heading: "Information we may collect", children: <p>Confirm which profile, contact, portfolio, device, and usage information the service collects, and whether any information is optional.</p> },
    { heading: "How information is used", children: <p>Document the purposes for operating cards, responding to requests, preventing abuse, improving the service, and meeting legal obligations.</p> },
    { heading: "Sharing and service providers", children: <p>List the hosting, storage, analytics, email, and monitoring providers actually used. Do not publish a provider list until it is verified.</p> },
    { heading: "Retention and deletion", children: <p>Replace this section with the approved retention schedule and the process for access, correction, export, or deletion requests.</p> },
    { heading: "Contact", children: <p>Replace this placeholder with the approved privacy contact: [privacy contact email] and the responsible legal entity: [legal business name].</p> },
  ]} />;
}
