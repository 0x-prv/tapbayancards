import { AdminShell } from "@/components/admin/admin-shell";
import { CardGenerator } from "@/components/admin/card-generator";

export default function NewAdminCardPage() { return <AdminShell active="provision"><div className="space-y-6"><div><p className="text-sm font-semibold text-brand">Provisioning</p><h1 className="mt-1 text-[28px] font-extrabold tracking-[-1px] sm:text-[34px]">Prepare a new card batch.</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-text-secondary">Create secure D1 records, then write the generated HTTPS URLs with NFC Tools.</p></div><CardGenerator /></div></AdminShell>; }
