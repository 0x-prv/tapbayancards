"use client";
import { RefreshCw } from "lucide-react";
import Link from "next/link";
import { AdminNotice } from "@/components/admin/admin-feedback";
export default function AdminError({ reset }: any) {
    return <main className="min-h-dvh bg-background text-text-primary">
      <div className="content-shell flex min-h-dvh items-center py-10">
        <section className="mx-auto w-full max-w-xl border border-border bg-surface p-6 shadow-[var(--shadow-sm)] sm:p-8">
          <h1 className="page-title">The admin workspace is unavailable.</h1>
          <p className="body-text mt-4 text-text-secondary">
            The live admin data could not be loaded. Try again, or return to the sign-in screen if your session has expired.
          </p>
          <AdminNotice tone="error" className="mt-6">
            Refresh the workspace to retry the request.
          </AdminNotice>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row">
            <button type="button" onClick={reset} className="btn btn-primary min-h-11">
              <RefreshCw aria-hidden="true" size={16} /> Try again
            </button>
            <Link href="/admin/login" className="btn btn-outline min-h-11">Return to sign in</Link>
          </div>
        </section>
      </div>
    </main>;
}
