import { notFound } from "next/navigation";
import { AdminShell } from "@/components/admin/admin-shell";
import { CardDetails } from "@/components/admin/card-details";
import { getCardDirectoryById } from "@/lib/db/cards";
import { listAuditLogs } from "@/lib/db/audit";
import { requireAdminPageSession } from "@/lib/auth/admin-session";

export default async function AdminCardDetailsPage({ params }: { params: Promise<{ id: string }> }) { await requireAdminPageSession(); const { id } = await params; const card = await getCardDirectoryById(id); if (!card) notFound(); const audit = await listAuditLogs({ entityType: "nfc_card", entityId: id, limit: 50 }); return <AdminShell active="cards"><CardDetails card={card} audit={audit} /></AdminShell>; }
