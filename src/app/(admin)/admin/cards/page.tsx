import { Plus } from "lucide-react";
import Link from "next/link";
import { AdminShell } from "@/components/admin/admin-shell";
import { CardTable } from "@/components/admin/card-table";

export default function AdminCardsPage() { return <AdminShell active="cards"><div className="space-y-6"><div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-sm font-semibold text-brand">Card management</p><h1 className="mt-1 text-[28px] font-extrabold tracking-[-1px] sm:text-[34px]">Your card inventory.</h1><p className="mt-2 text-sm leading-6 text-text-secondary">Search records, review ownership, and copy stable destinations.</p></div><Link href="/admin/cards/new" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-brand px-5 text-sm font-bold text-text-on-dark shadow-lg shadow-brand/20 hover:bg-brand-hover"><Plus size={16} /> Provision cards</Link></div><CardTable /></div></AdminShell>; }
