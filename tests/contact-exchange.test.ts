import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { D1Database } from "@cloudflare/workers-types";
import { deleteContactLead, getContactLead, setContactExchangeEnabled, setContactLeadRead, submitContactLead } from "../src/lib/db/contact-exchange.ts";
import { contactSubmissionSchema } from "../src/lib/validation/contact-exchange.ts";

type StoredLead = { id: string; cardId: string; fullName: string; email: string | null; phone: string | null; company: string | null; message: string | null; consentedAt: string; keyHash: string; createdAt: string; readAt: string | null };

class ContactStatement {
  values: unknown[] = [];
  readonly db: ContactDatabase;
  readonly sql: string;
  constructor(db: ContactDatabase, sql: string) { this.db = db; this.sql = sql; }
  bind(...values: unknown[]) { this.values = values; return this; }
  async first<T>() {
    if (this.sql.startsWith("SELECT id FROM contact_exchange_leads WHERE card_id")) {
      const lead = [...this.db.leads.values()].find((item) => item.cardId === this.values[0] && item.keyHash === this.values[1]);
      return (lead ? { id: lead.id } : null) as T | null;
    }
    if (this.sql.startsWith("SELECT id, full_name, email")) {
      const lead = this.db.leads.get(String(this.values[1]));
      return (lead && lead.cardId === this.values[0] ? { id: lead.id, full_name: lead.fullName, email: lead.email, phone: lead.phone, company: lead.company, message: lead.message, created_at: lead.createdAt, read_at: lead.readAt, consented_at: lead.consentedAt } : null) as T | null;
    }
    if (this.sql.startsWith("SELECT 1 AS enabled")) return (this.db.enabledCards.has(String(this.values[0])) ? { enabled: 1 } : null) as T | null;
    if (this.sql.startsWith("SELECT COUNT(*) AS total")) return { total: [...this.db.leads.values()].filter((lead) => lead.cardId === this.values[0] && (!this.sql.includes("read_at IS NULL") || lead.readAt === null)).length } as T;
    return null;
  }
  async all<T>() {
    const cardId = String(this.values[0]);
    const results = [...this.db.leads.values()].filter((lead) => lead.cardId === cardId).map((lead) => ({ id: lead.id, full_name: lead.fullName, email: lead.email, phone: lead.phone, company: lead.company, message: lead.message?.slice(0, 180) ?? null, created_at: lead.createdAt, read_at: lead.readAt })) as T[];
    return { results };
  }
  async run() {
    if (this.sql.startsWith("UPDATE public_profiles SET contact_exchange_enabled")) {
      if (this.values[2] !== this.db.validOwnerSession || this.values[1] !== this.db.validOwnerCard) return { meta: { changes: 0 } };
      const cardId = String(this.values[1]);
      if (this.values[0] === 1) this.db.enabledCards.add(cardId); else this.db.enabledCards.delete(cardId);
      return { meta: { changes: 1 } };
    }
    if (this.sql.startsWith("UPDATE contact_exchange_leads")) {
      const lead = this.db.leads.get(String(this.values[2]));
      if (!lead || lead.cardId !== this.values[1]) return { meta: { changes: 0 } };
      lead.readAt = this.values[0] === 1 ? lead.readAt ?? "2026-11-25T12:00:00.000Z" : null;
      return { meta: { changes: 1 } };
    }
    if (this.sql.startsWith("DELETE FROM contact_exchange_leads")) {
      const lead = this.db.leads.get(String(this.values[1]));
      if (!lead || lead.cardId !== this.values[0]) return { meta: { changes: 0 } };
      this.db.leads.delete(lead.id);
      return { meta: { changes: 1 } };
    }
    return { meta: { changes: 1 } };
  }
}

class ContactDatabase {
  enabledCards = new Set(["card-a", "card-b"]);
  leads = new Map<string, StoredLead>();
  rates = new Map<string, number>();
  validOwnerCard = "card-a";
  validOwnerSession = "owner-session-a";
  prepare(sql: string) { return new ContactStatement(this, sql); }
  async batch(statements: ContactStatement[]) {
    let previousChanges = 0;
    for (const statement of statements) {
      if (statement.sql.startsWith("INSERT INTO contact_exchange_rate_limits")) {
        const [rateHash, , cardId, submissionHash, maxCount, maxRateKeys, maxLeads] = statement.values;
        if (!this.enabledCards.has(String(cardId)) || [...this.leads.values()].some((lead) => lead.cardId === cardId && lead.keyHash === submissionHash)) { previousChanges = 0; continue; }
        if ([...this.leads.values()].filter((lead) => lead.cardId === cardId).length >= Number(maxLeads)) { previousChanges = 0; continue; }
        if (!this.rates.has(String(rateHash)) && this.rates.size >= Number(maxRateKeys)) { previousChanges = 0; continue; }
        const count = this.rates.get(String(rateHash)) ?? 0;
        if (count >= Number(maxCount)) { previousChanges = 0; continue; }
        this.rates.set(String(rateHash), count + 1); previousChanges = 1;
      } else if (statement.sql.startsWith("INSERT INTO contact_exchange_leads")) {
        const [id, cardId, fullName, email, phone, company, message, keyHash] = statement.values;
        const duplicate = [...this.leads.values()].some((lead) => lead.cardId === cardId && lead.keyHash === keyHash);
        if (previousChanges === 1 && this.enabledCards.has(String(cardId)) && !duplicate) {
          this.leads.set(String(id), { id: String(id), cardId: String(cardId), fullName: String(fullName), email: email ? String(email) : null, phone: phone ? String(phone) : null, company: company ? String(company) : null, message: message ? String(message) : null, consentedAt: "2026-11-25T12:00:00.000Z", keyHash: String(keyHash), createdAt: "2026-11-25T12:00:00.000Z", readAt: null });
          previousChanges = 1;
        } else previousChanges = 0;
      }
    }
    return statements.map((_, index) => ({ meta: { changes: index === 2 ? previousChanges : 1 } }));
  }
}

const asD1 = (db: ContactDatabase) => db as unknown as D1Database;
const validPayload = (overrides: Record<string, unknown> = {}) => contactSubmissionSchema.parse({ fullName: "Jamie Rivera", email: "jamie@example.com", phone: "", company: "Studio North", message: "Let's connect.", consent: true, submissionKey: crypto.randomUUID(), website: "", ...overrides });

test("submission validation requires a name, consent, and one valid contact method", () => {
  assert.equal(contactSubmissionSchema.safeParse(validPayload()).success, true);
  assert.equal(contactSubmissionSchema.safeParse(validPayload({ email: "", phone: "+639171234567" })).success, true);
  assert.equal(contactSubmissionSchema.safeParse({ ...validPayload(), fullName: "   " }).success, false);
  assert.equal(contactSubmissionSchema.safeParse({ ...validPayload(), email: "", phone: "" }).success, false);
  assert.equal(contactSubmissionSchema.safeParse({ ...validPayload(), email: "not-an-email" }).success, false);
  assert.equal(contactSubmissionSchema.safeParse({ ...validPayload(), consent: false }).success, false);
  assert.equal(contactSubmissionSchema.safeParse({ ...validPayload(), message: "x".repeat(2001) }).success, false);
});

test("submission rate limit allows five contacts per network window and is idempotent on retries", async () => {
  const prior = process.env.CONTACT_EXCHANGE_RATE_SECRET;
  process.env.CONTACT_EXCHANGE_RATE_SECRET = "phase-ten-test-secret-with-more-than-32-characters";
  try {
    const db = new ContactDatabase();
    const base = { cardId: "card-a", networkAddress: "203.0.113.41", now: new Date("2026-11-25T12:00:00Z") };
    const firstPayload = validPayload();
    assert.equal(await submitContactLead({ ...firstPayload, ...base }, asD1(db)), "created");
    assert.equal(await submitContactLead({ ...firstPayload, ...base }, asD1(db)), "duplicate");
    for (let index = 0; index < 4; index += 1) assert.equal(await submitContactLead({ ...validPayload(), ...base }, asD1(db)), "created");
    assert.equal(await submitContactLead({ ...validPayload(), ...base }, asD1(db)), "rate-limited");
    assert.equal(db.leads.size, 5);
    assert.ok([...db.rates.keys()].every((key) => !key.includes("203.0.113.41")));
    assert.equal(await submitContactLead({ ...validPayload(), ...base, now: new Date("2026-11-25T12:10:01Z") }, asD1(db)), "created");
  } finally {
    if (prior === undefined) delete process.env.CONTACT_EXCHANGE_RATE_SECRET;
    else process.env.CONTACT_EXCHANGE_RATE_SECRET = prior;
  }
});

test("disabled exchange rejects public submissions while preserving saved leads", async () => {
  const prior = process.env.CONTACT_EXCHANGE_RATE_SECRET;
  process.env.CONTACT_EXCHANGE_RATE_SECRET = "phase-ten-test-secret-with-more-than-32-characters";
  try {
    const db = new ContactDatabase();
    const payload = validPayload();
    assert.equal(await submitContactLead({ ...payload, cardId: "card-a", networkAddress: "198.51.100.3" }, asD1(db)), "created");
    db.enabledCards.delete("card-a");
    assert.equal(await submitContactLead({ ...validPayload(), cardId: "card-a", networkAddress: "198.51.100.3" }, asD1(db)), "disabled");
    assert.equal(db.leads.size, 1);
  } finally {
    if (prior === undefined) delete process.env.CONTACT_EXCHANGE_RATE_SECRET;
    else process.env.CONTACT_EXCHANGE_RATE_SECRET = prior;
  }
});

test("owner setting authorization and all lead mutations stay card-scoped, including deletion", async () => {
  const db = new ContactDatabase();
  assert.equal(await setContactExchangeEnabled({ cardId: "card-a", ownerSessionId: "attacker", enabled: false }, asD1(db)), false);
  assert.equal(await setContactExchangeEnabled({ cardId: "card-a", ownerSessionId: "owner-session-a", enabled: false }, asD1(db)), true);
  db.leads.set("lead-a", { id: "lead-a", cardId: "card-a", fullName: "Jamie Rivera", email: "jamie@example.com", phone: null, company: null, message: "Hello", consentedAt: "2026-11-25T12:00:00.000Z", keyHash: "key-a", createdAt: "2026-11-25T12:00:00.000Z", readAt: null });
  assert.equal(await getContactLead({ cardId: "card-b", leadId: "lead-a" }, asD1(db)), null);
  assert.equal(await setContactLeadRead({ cardId: "card-b", leadId: "lead-a", read: true }, asD1(db)), false);
  assert.equal(await deleteContactLead({ cardId: "card-b", leadId: "lead-a" }, asD1(db)), false);
  assert.ok(await getContactLead({ cardId: "card-a", leadId: "lead-a" }, asD1(db)));
  assert.equal(await setContactLeadRead({ cardId: "card-a", leadId: "lead-a", read: true }, asD1(db)), true);
  assert.equal(await deleteContactLead({ cardId: "card-a", leadId: "lead-a" }, asD1(db)), true);
  assert.equal(await getContactLead({ cardId: "card-a", leadId: "lead-a" }, asD1(db)), null);

  const routes = readFileSync(new URL("../src/app/api/owner/leads/[leadId]/route.ts", import.meta.url), "utf8");
  const listRoute = readFileSync(new URL("../src/app/api/owner/leads/route.ts", import.meta.url), "utf8");
  assert.match(routes, /requireOwnerRequest\(request\)/g);
  assert.match(listRoute, /requireOwnerRequest\(request\)/);
  assert.match(routes, /cardId: session\.cardId/);
  assert.match(routes, /DELETE/);
});

test("the public form is hidden unless enabled and public submissions require consent and same-origin JSON", () => {
  const page = readFileSync(new URL("../src/app/(public)/card/[slug]/page.tsx", import.meta.url), "utf8");
  const route = readFileSync(new URL("../src/app/api/contact-exchange/[slug]/route.ts", import.meta.url), "utf8");
  const dashboard = readFileSync(new URL("../src/components/owner/owner-dashboard.tsx", import.meta.url), "utf8");
  assert.match(page, /loaded\.contactExchangeEnabled \? <ContactExchangeButton/);
  assert.match(route, /isSameOriginRequest\(request\)/);
  assert.match(route, /contactSubmissionSchema\.safeParse/);
  assert.match(route, /getEnabledContactExchangeCardId/);
  assert.match(dashboard, /Allow contact sharing/);
  assert.match(dashboard, /Contacts/);
  const migration = readFileSync(new URL("../migrations/0024_contact_exchange.sql", import.meta.url), "utf8");
  assert.match(migration, /contact_exchange_enabled INTEGER NOT NULL DEFAULT 0/);
  assert.match(migration, /idx_contact_exchange_leads_card_created/);
  assert.match(migration, /idx_contact_exchange_leads_card_unread/);
  assert.match(migration, /contact_exchange_rate_limits/);
  const publicProfileApi = readFileSync(new URL("../src/app/api/profiles/route.ts", import.meta.url), "utf8");
  assert.doesNotMatch(publicProfileApi, /contact_exchange_leads/);
});

test("contact storage and the distributed rate-key table have hard per-card/global bounds", async () => {
  const prior = process.env.CONTACT_EXCHANGE_RATE_SECRET;
  process.env.CONTACT_EXCHANGE_RATE_SECRET = "phase-ten-test-secret-with-more-than-32-characters";
  try {
    const db = new ContactDatabase();
    for (let index = 0; index < 1_000; index += 1) db.leads.set(`lead-${index}`, { id: `lead-${index}`, cardId: "card-a", fullName: "Existing", email: "existing@example.com", phone: null, company: null, message: null, consentedAt: "2026-11-25T12:00:00.000Z", keyHash: `key-${index}`, createdAt: "2026-11-25T12:00:00.000Z", readAt: null });
    assert.equal(await submitContactLead({ ...validPayload(), cardId: "card-a", networkAddress: "203.0.113.41" }, asD1(db)), "capacity");
    assert.equal(db.leads.size, 1_000);
    const source = readFileSync(new URL("../src/lib/db/contact-exchange.ts", import.meta.url), "utf8");
    assert.match(source, /MAX_LEADS_PER_CARD = 1_000/);
    assert.match(source, /MAX_RATE_LIMIT_KEYS = 50_000/);
    assert.match(source, /SELECT COUNT\(\*\) FROM contact_exchange_leads WHERE card_id = \?3/);
  } finally {
    if (prior === undefined) delete process.env.CONTACT_EXCHANGE_RATE_SECRET;
    else process.env.CONTACT_EXCHANGE_RATE_SECRET = prior;
  }
});
