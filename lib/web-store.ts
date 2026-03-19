import { eq } from "drizzle-orm";
import { randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { db } from "./db";
import { organizations, stores, webUsers } from "./db/schema";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";

const WEB_SESSION_COOKIE = "kirana_web_session";
const SESSION_MAX_AGE = 60 * 60 * 24 * 30;

function getJwtSecret() {
  const secret = process.env.JWT_SECRET ?? process.env.TELEGRAM_BOT_TOKEN;
  if (!secret) throw new Error("JWT_SECRET must be set");
  return new TextEncoder().encode(secret + "_web");
}

function generateInviteCode(): string {
  return `WEB-${randomBytes(4).toString("hex").toUpperCase()}`;
}

// ── Password hashing ─────────────────────────────────────────────────────────

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  const hashBuf = Buffer.from(hash, "hex");
  const derived = scryptSync(password, salt, 64);
  return timingSafeEqual(hashBuf, derived);
}

// ── Register / Login ─────────────────────────────────────────────────────────

export async function registerWebUser(
  email: string,
  password: string,
  name: string,
): Promise<{ success: true; userId: number } | { success: false; error: string }> {
  const existing = await db
    .select({ id: webUsers.id })
    .from(webUsers)
    .where(eq(webUsers.email, email.toLowerCase()))
    .limit(1);

  if (existing.length > 0) return { success: false, error: "Email already registered" };

  const passwordHash = hashPassword(password);
  const [user] = await db
    .insert(webUsers)
    .values({ email: email.toLowerCase(), passwordHash, name })
    .returning({ id: webUsers.id });

  return { success: true, userId: user.id };
}

export async function loginWebUser(
  email: string,
  password: string,
): Promise<{ success: true; userId: number; name: string } | { success: false; error: string }> {
  const [user] = await db
    .select()
    .from(webUsers)
    .where(eq(webUsers.email, email.toLowerCase()))
    .limit(1);

  if (!user) return { success: false, error: "Invalid email or password" };
  if (!verifyPassword(password, user.passwordHash)) {
    return { success: false, error: "Invalid email or password" };
  }

  return { success: true, userId: user.id, name: user.name };
}

// ── Session ───────────────────────────────────────────────────────────────────

export async function createWebSession(userId: number) {
  const token = await new SignJWT({ webUserId: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE}s`)
    .sign(getJwtSecret());

  const cookieStore = await cookies();
  cookieStore.set(WEB_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: SESSION_MAX_AGE,
    path: "/",
  });
}

export async function getWebSession(): Promise<{ webUserId: number } | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(WEB_SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    return { webUserId: payload.webUserId as number };
  } catch {
    return null;
  }
}

export async function clearWebSession() {
  const cookieStore = await cookies();
  cookieStore.delete(WEB_SESSION_COOKIE);
}

// ── Store resolution ─────────────────────────────────────────────────────────

/**
 * Get or create a dedicated store for this web user.
 * Stores the storeId directly on the webUsers row — no collision with Telegram users.
 */
export async function resolveWebStore(webUserId: number, name: string): Promise<number> {
  const [user] = await db
    .select({ storeId: webUsers.storeId })
    .from(webUsers)
    .where(eq(webUsers.id, webUserId))
    .limit(1);

  if (user?.storeId) return user.storeId;

  // Create a fresh org + store for this web user
  const inviteCode = generateInviteCode();
  const [org] = await db
    .insert(organizations)
    .values({ name: `${name}'s Store`, inviteCode })
    .returning({ id: organizations.id });

  const [store] = await db
    .insert(stores)
    .values({ orgId: org.id, name: `${name}'s Store` })
    .returning({ id: stores.id });

  // Save storeId on the web user row
  await db.update(webUsers).set({ storeId: store.id }).where(eq(webUsers.id, webUserId));

  return store.id;
}

export async function getWebUserStore(webUserId: number): Promise<{
  storeId: number;
  orgName: string;
  inviteCode: string;
} | null> {
  const [user] = await db
    .select({ storeId: webUsers.storeId })
    .from(webUsers)
    .where(eq(webUsers.id, webUserId))
    .limit(1);

  if (!user?.storeId) return null;

  const [store] = await db
    .select({ id: stores.id, orgId: stores.orgId })
    .from(stores)
    .where(eq(stores.id, user.storeId))
    .limit(1);

  if (!store) return null;

  const [org] = await db
    .select({ name: organizations.name, inviteCode: organizations.inviteCode })
    .from(organizations)
    .where(eq(organizations.id, store.orgId))
    .limit(1);

  if (!org) return null;
  return { storeId: store.id, orgName: org.name, inviteCode: org.inviteCode };
}
