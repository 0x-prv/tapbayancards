
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  ),
  title: { default: "Tapbayan Cards | Digital NFC Business Cards", template: "%s | Tapbayan Cards", },
  description:
    "Create and share your digital business card with one tap. Customize your profile, showcase your portfolio, and connect instantly with Tapbayan Cards.",
  applicationName: "Tapbayan Cards",
  icons: { icon: [{ url: "/icons/tapbayan-cards.ico", sizes: "16x16 32x32 48x48" }, { url: "/icons/app-icon.svg", type: "image/svg+xml" }, ], apple: "/icons/app-icon.svg", },
  openGraph: { type: "website", siteName: "Tapbayan Cards", title: "Tapbayan Cards | Digital NFC Business Cards", description: "Create and share your digital business card with one tap.", images: [{ url: "/social-preview.svg", width: 1200, height: 630, alt: "Tapbayan Cards digital NFC business cards" }], },
  twitter: { card: "summary_large_image", title: "Tapbayan Cards | Digital NFC Business Cards", description: "Create and share your digital business card with one tap.", images: ["/social-preview.svg"], },
  keywords: [
    "Tapbayan Cards",
    "NFC Business Card",
    "Digital Business Card",
    "Smart Business Card",
    "Contactless Networking",
  ],
  robots: { index: true, follow: true, },
};

// themeColor tints the mobile browser chrome and cannot read a CSS variable,
// so this literal must stay in step with --background in globals.css.
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#faf8f2", };

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-dvh antialiased">
        {children}
      </body>
    </html>
  );
}
