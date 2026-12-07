"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
export function LegacySectionHashRedirect({ slug, sectionIds }: any) {
    const router = useRouter();
    useEffect(() => {
        let id;
        try {
            id = decodeURIComponent(window.location.hash.slice(1));
        } catch  {
            return;
        }
        if (id && sectionIds.includes(id)) router.replace(`/card/${encodeURIComponent(slug)}/${encodeURIComponent(id)}`);
    }, [
        router,
        sectionIds,
        slug
    ]);
    return null;
}
