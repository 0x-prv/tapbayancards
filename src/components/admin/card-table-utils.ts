import type { CardStatus } from "@/types/card";

export const ADMIN_CARD_PAGE_SIZE = 10;

export function getCardDirectoryPageCount(total: number, pageSize = ADMIN_CARD_PAGE_SIZE): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

export function buildCardDirectoryQuery(input: { page: number; query: string; status: "all" | CardStatus; industry: string; pageSize?: number }): string {
  const params = new URLSearchParams({ page: String(input.page), pageSize: String(input.pageSize ?? ADMIN_CARD_PAGE_SIZE) });
  const query = input.query.trim();
  if (query) params.set("query", query);
  if (input.status !== "all") params.set("status", input.status);
  if (input.industry !== "all") params.set("industry", input.industry);
  return params.toString();
}

