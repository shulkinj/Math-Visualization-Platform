/**
 * The only code that writes SQL. Everything about a class goes through `tenantData`, which needs a signed-in
 * user and limits every query to their tenant. `signInData` is the exception, for before we know who it is.
 */
import type { Workspace } from "../../src/core/classApi";
import type { SqlDriver } from "./driver";

export type Role = "teacher" | "student";

/** Who is asking. Only a session lookup makes one. */
export interface SignedIn {
  userId: string;
  tenantId: string;
  role: Role;
}

export interface StoredSession extends SignedIn {
  provider: string;
  subject: string;
  createdAt: number;
  lastSeenAt: number;
}

export function signInData(db: SqlDriver) {
  const findIdentity = async (provider: string, subject: string): Promise<SignedIn | null> => {
    const rows = await db.all<SignedIn>(
      `SELECT u.id AS userId, u.tenant_id AS tenantId, u.role AS role
         FROM identities i JOIN users u ON u.id = i.user_id
        WHERE i.provider = ? AND i.subject = ?`,
      [provider, subject],
    );
    return rows[0] ?? null;
  };

  return {
    /** True if the tables are there. */
    async ready(): Promise<boolean> {
      await db.all("SELECT id FROM tenants LIMIT 1", []);
      return true;
    },

    /** The teacher with this identity. Their first sign-in makes them an empty workspace. */
    async findOrAddTeacher(provider: string, subject: string, now: number): Promise<SignedIn> {
      const found = await findIdentity(provider, subject);
      if (found) return found;
      const [tenantId, userId] = [crypto.randomUUID(), crypto.randomUUID()];
      try {
        await db.write([
          { sql: "INSERT INTO tenants (id, created_at) VALUES (?, ?)", params: [tenantId, now] },
          {
            sql: "INSERT INTO users (id, tenant_id, role, created_at) VALUES (?, ?, 'teacher', ?)",
            params: [userId, tenantId, now],
          },
          {
            sql: "INSERT INTO identities (provider, subject, tenant_id, user_id, created_at) VALUES (?, ?, ?, ?, ?)",
            params: [provider, subject, tenantId, userId, now],
          },
        ]);
      } catch (e) {
        // Two first sign-ins at once: the other one won, and nothing of this one was kept.
        const other = await findIdentity(provider, subject);
        if (other) return other;
        throw e;
      }
      return { userId, tenantId, role: "teacher" };
    },

    /** Start a session. Also ends the one it replaces, and clears out any last used before `oldest`. */
    async startSession(session: StoredSession, tokenHash: string, replaces: string | null, oldest: number) {
      await db.write([
        { sql: "DELETE FROM sessions WHERE last_seen_at < ? OR token_hash = ?", params: [oldest, replaces] },
        {
          sql: `INSERT INTO sessions (token_hash, tenant_id, user_id, provider, subject, created_at, last_seen_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)`,
          params: [
            tokenHash,
            session.tenantId,
            session.userId,
            session.provider,
            session.subject,
            session.createdAt,
            session.lastSeenAt,
          ],
        },
      ]);
    },

    async findSession(tokenHash: string): Promise<StoredSession | null> {
      const rows = await db.all<StoredSession>(
        `SELECT s.user_id AS userId, s.tenant_id AS tenantId, u.role AS role, s.provider AS provider,
                s.subject AS subject, s.created_at AS createdAt, s.last_seen_at AS lastSeenAt
           FROM sessions s JOIN users u ON u.id = s.user_id AND u.tenant_id = s.tenant_id
          WHERE s.token_hash = ?`,
        [tokenHash],
      );
      return rows[0] ?? null;
    },

    async touchSession(tokenHash: string, now: number) {
      await db.write([{ sql: "UPDATE sessions SET last_seen_at = ? WHERE token_hash = ?", params: [now, tokenHash] }]);
    },

    async endSession(tokenHash: string) {
      await db.write([{ sql: "DELETE FROM sessions WHERE token_hash = ?", params: [tokenHash] }]);
    },
  };
}

export function tenantData(db: SqlDriver, who: SignedIn) {
  return {
    async workspace(): Promise<Workspace | null> {
      const rows = await db.all<Workspace>("SELECT id, created_at AS createdAt FROM tenants WHERE id = ?", [
        who.tenantId,
      ]);
      return rows[0] ?? null;
    },
  };
}

export type TenantData = ReturnType<typeof tenantData>;
