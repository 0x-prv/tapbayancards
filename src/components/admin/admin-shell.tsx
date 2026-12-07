import { redirect } from "next/navigation";
import { AdminHeader } from "@/components/admin/admin-header";
import { AdminSidebar } from "@/components/admin/admin-sidebar";
import { getAdminPageSession } from "@/lib/auth/admin-session";
export async function AdminShell({ children, active = "overview" }: any) {
    const session = await getAdminPageSession();
    if (!session) redirect("/admin/login");
    return <div className="min-h-dvh bg-background text-text-primary">
      <AdminHeader active={active} />
      <div className="mx-auto flex w-full max-w-[var(--layout-admin-max)]">
        <AdminSidebar active={active} />
        <main id="admin-main" tabIndex={-1} className="min-w-0 flex-1 px-4 pb-[calc(96px+var(--safe-bottom))] pt-7 sm:px-6 lg:px-8 lg:pb-12 lg:pt-9">
          {children}
        </main>
      </div>
    </div>;
}
