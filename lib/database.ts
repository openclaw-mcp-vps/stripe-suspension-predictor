import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

const dataDir = path.join(process.cwd(), ".data");
const grantsPath = path.join(dataDir, "access-grants.json");
const eventsPath = path.join(dataDir, "webhook-events.json");

export type AccessGrant = {
  id: string;
  email: string;
  sessionId: string;
  token: string;
  createdAt: string;
  expiresAt: string;
};

type WebhookEventRecord = {
  id: string;
  receivedAt: string;
};

async function ensureDataFile(filePath: string) {
  await mkdir(dataDir, { recursive: true });
  try {
    await readFile(filePath, "utf8");
  } catch {
    await writeFile(filePath, "[]", "utf8");
  }
}

async function readJsonArray<T>(filePath: string): Promise<T[]> {
  await ensureDataFile(filePath);
  const raw = await readFile(filePath, "utf8");
  try {
    return JSON.parse(raw) as T[];
  } catch {
    return [];
  }
}

async function writeJsonArray<T>(filePath: string, value: T[]) {
  await ensureDataFile(filePath);
  await writeFile(filePath, JSON.stringify(value, null, 2), "utf8");
}

export async function hasProcessedEvent(eventId: string): Promise<boolean> {
  const events = await readJsonArray<WebhookEventRecord>(eventsPath);
  return events.some((evt) => evt.id === eventId);
}

export async function markEventProcessed(eventId: string): Promise<void> {
  const events = await readJsonArray<WebhookEventRecord>(eventsPath);
  if (events.some((evt) => evt.id === eventId)) {
    return;
  }
  events.push({ id: eventId, receivedAt: new Date().toISOString() });
  await writeJsonArray(eventsPath, events);
}

export async function upsertAccessGrant(input: { email: string; sessionId: string }) {
  const grants = await readJsonArray<AccessGrant>(grantsPath);
  const normalizedEmail = input.email.trim().toLowerCase();
  const existing = grants.find((grant) => grant.sessionId === input.sessionId || grant.email === normalizedEmail);

  const now = new Date();
  const expiresAt = new Date(now);
  expiresAt.setDate(expiresAt.getDate() + 31);

  if (existing) {
    existing.email = normalizedEmail;
    existing.sessionId = input.sessionId;
    existing.expiresAt = expiresAt.toISOString();
    await writeJsonArray(grantsPath, grants);
    return existing;
  }

  const created: AccessGrant = {
    id: crypto.randomUUID(),
    email: normalizedEmail,
    sessionId: input.sessionId,
    token: crypto.randomBytes(32).toString("hex"),
    createdAt: now.toISOString(),
    expiresAt: expiresAt.toISOString()
  };

  grants.push(created);
  await writeJsonArray(grantsPath, grants);
  return created;
}

export async function getGrantBySessionId(sessionId: string) {
  const grants = await readJsonArray<AccessGrant>(grantsPath);
  return grants.find((grant) => grant.sessionId === sessionId);
}

export async function getGrantByEmail(email: string) {
  const grants = await readJsonArray<AccessGrant>(grantsPath);
  const normalizedEmail = email.trim().toLowerCase();
  return grants.find((grant) => grant.email === normalizedEmail);
}

export async function isValidAccessToken(token: string): Promise<boolean> {
  const grants = await readJsonArray<AccessGrant>(grantsPath);
  const now = Date.now();

  return grants.some((grant) => grant.token === token && new Date(grant.expiresAt).getTime() > now);
}
