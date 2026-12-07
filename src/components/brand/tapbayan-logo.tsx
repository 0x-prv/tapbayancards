import Image from "next/image";

type TapbayanLogoProps = {
  className?: string;
  appearance?: "light" | "dark";
  alt?: string;
  priority?: boolean;
};

/** Theme-aware logo with reserved dimensions to avoid layout shifts. */
export function TapbayanLogo({ className = "", appearance, alt = "Tapbayan", priority = false }: TapbayanLogoProps) {
  const shared = `tapbayan-logo ${className}`;
  return (
    <span className={shared} data-logo-appearance={appearance} aria-hidden={alt === "" || undefined}>
      <Image className="tapbayan-logo-light" src="/logos/tapbayan-logo-light.png" alt={alt} width={638} height={483} priority={priority} />
      <Image className="tapbayan-logo-dark" src="/logos/tapbayan-logo-dark.png" alt={alt} width={638} height={483} priority={priority} />
    </span>
  );
}
