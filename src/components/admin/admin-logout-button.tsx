"use client";
import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
export function AdminLogoutButton() {
    const router = useRouter();
    const [busy, setBusy] = useState(false);
    async function logout() {
        if (busy) return;
        setBusy(true);
        try {
            await fetch("/api/admin/logout", { method: "POST", credentials: "same-origin" });
            router.push("/admin/login");
        } finally{
            setBusy(false);
        }
    }
    return <button type="button" onClick={logout} disabled={busy} className="btn btn-quiet min-h-11 px-2 text-xs sm:px-3">
      <LogOut aria-hidden="true" size={15} />
      <span className="hidden sm:inline">{busy ? "Signing out…" : "Sign out"}</span>
      <span className="sr-only sm:hidden">{busy ? "Signing out" : "Sign out"}</span>
    </button>;
}
