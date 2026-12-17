"use client";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { ProfileSectionIconView } from "@/components/profile/profile-section-navigation";

export type ProfileMenuLink = { id: string; label: string; icon: string; href: string };
export type ProfileMenuGroupView = { key: string; label: string; links: ProfileMenuLink[] };

/**
 * The public card's menu: a hamburger button in the footer that opens a
 * bottom sheet listing the card's sections, grouped by the profile types the
 * owner turned on. With a single group the heading is left out.
 */
export function ProfileMenu({ groups }: { groups: ProfileMenuGroupView[] }) {
    const dialog = useRef<HTMLDialogElement>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    const closeButton = useRef<HTMLButtonElement>(null);
    useEffect(() => {
        const node = dialog.current;
        if (!node) return;
        const restore = () => trigger.current?.focus();
        node.addEventListener("close", restore);
        return () => node.removeEventListener("close", restore);
    }, []);
    if (!groups.length) return null;
    const showHeadings = groups.length > 1;
    function open() {
        dialog.current?.showModal();
        requestAnimationFrame(() => closeButton.current?.focus());
    }
    function close() {
        dialog.current?.close();
    }
    return <>
      <button ref={trigger} type="button" className="profile-menu-trigger" aria-haspopup="dialog" onClick={open}>
        <Menu aria-hidden="true" size={19} />
        <span>Menu</span>
      </button>
      <dialog ref={dialog} className="payment-dialog profile-menu-dialog" aria-labelledby="profile-menu-title" onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
        <section className="profile-menu-sheet">
          <div className="payment-grab" aria-hidden="true" />
          <header className="profile-menu-heading">
            <h2 id="profile-menu-title">Menu</h2>
            <button ref={closeButton} type="button" className="payment-close" aria-label="Close menu" onClick={close}>
              <X aria-hidden="true" size={19} />
            </button>
          </header>
          {groups.map((group) => <nav className="profile-menu-group" aria-label={showHeadings ? group.label : "Profile sections"} key={group.key}>
            {showHeadings ? <h3 className="profile-menu-group-title">{group.label}</h3> : null}
            <ul>
              {group.links.map((link) => <li key={link.id}>
                <Link href={link.href} className="profile-section-navigation-link" onClick={close}>
                  <ProfileSectionIconView icon={link.icon} />
                  <span>{link.label}</span>
                </Link>
              </li>)}
            </ul>
          </nav>)}
        </section>
      </dialog>
    </>;
}
