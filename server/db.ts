import { eq, and, isNull, desc } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import {
  users,
  folders,
  files,
  permissions,
  announcements,
  systemConfig,
  announcementAttachments,
  fees,
  feeHistory,
  InsertUser,
  InsertFolder,
  InsertFile,
  InsertPermission,
  InsertAnnouncement,
  InsertSystemConfig,
  InsertAnnouncementAttachment,
  InsertFee,
  InsertFeeHistory,
} from "../drizzle/schema";
import { ENV } from "./_core/env";

let _db: ReturnType<typeof drizzle> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

// ─── Users ───────────────────────────────────────────────────────────────────

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required for upsert");
  const db = await getDb();
  if (!db) { console.warn("[Database] Cannot upsert user: database not available"); return; }

  const values: InsertUser = { openId: user.openId, email: user.email ?? "" };
  const updateSet: Record<string, unknown> = {};

  const assign = (field: keyof InsertUser) => {
    const v = user[field];
    if (v === undefined) return;
    (values as any)[field] = v;
    updateSet[field] = v;
  };

  (["name", "email", "loginMethod", "passwordHash", "role", "isActive", "lastSignedIn"] as (keyof InsertUser)[]).forEach(assign);

  if (!values.lastSignedIn) values.lastSignedIn = new Date();
  if (user.role === undefined && user.openId === ENV.ownerOpenId) {
    values.role = "admin";
    updateSet.role = "admin";
  }
  if (Object.keys(updateSet).length === 0) updateSet.lastSignedIn = new Date();

  await db.insert(users).values(values).onDuplicateKeyUpdate({ set: updateSet });
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result[0];
}

export async function getUserByEmail(email: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.email, email)).limit(1);
  return result[0];
}

export async function getUserById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return result[0];
}

export async function getAllUsers() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(users).orderBy(desc(users.createdAt));
}

export async function createUser(data: {
  email: string;
  name: string;
  passwordHash: string;
  role: "user" | "admin" | "moderator";
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const openId = `local_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  await db.insert(users).values({
    openId,
    email: data.email,
    name: data.name,
    passwordHash: data.passwordHash,
    role: data.role,
    loginMethod: "local",
    isActive: true,
  });
  return getUserByEmail(data.email);
}

export async function updateUser(id: number, data: Partial<{ name: string; email: string; role: "user" | "admin" | "moderator"; isActive: boolean; passwordHash: string }>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(users).set({ ...data, updatedAt: new Date() }).where(eq(users.id, id));
}

// ─── Folders ─────────────────────────────────────────────────────────────────

export async function getRootFolders() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(folders).where(isNull(folders.parentFolderId)).orderBy(folders.name);
}

export async function getSubfolders(parentFolderId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(folders).where(eq(folders.parentFolderId, parentFolderId)).orderBy(folders.name);
}

export async function getFolderById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(folders).where(eq(folders.id, id)).limit(1);
  return result[0];
}

export async function createFolder(data: InsertFolder) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(folders).values(data);
  const insertId = (result as any)[0]?.insertId ?? (result as any).insertId;
  return getFolderById(Number(insertId));
}

export async function updateFolder(id: number, data: Partial<{ name: string; description: string | null; updatedAt: Date }>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(folders).set(data).where(eq(folders.id, id));
}

export async function deleteFolder(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  // Delete permissions, files and subfolders first
  await db.delete(permissions).where(eq(permissions.folderId, id));
  const folderFiles = await getFilesByFolder(id);
  for (const f of folderFiles) {
    await db.delete(permissions).where(eq(permissions.fileId, f.id));
  }
  await db.delete(files).where(eq(files.folderId, id));
  await db.delete(folders).where(eq(folders.id, id));
}

// ─── Files ───────────────────────────────────────────────────────────────────

export async function getFilesByFolder(folderId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(files).where(eq(files.folderId, folderId)).orderBy(files.name);
}

export async function getFileById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(files).where(eq(files.id, id)).limit(1);
  return result[0];
}

export async function createFile(data: InsertFile) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(files).values(data);
  const insertId = (result as any)[0]?.insertId ?? (result as any).insertId;
  return getFileById(Number(insertId));
}

export async function deleteFile(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(permissions).where(eq(permissions.fileId, id));
  await db.delete(files).where(eq(files.id, id));
}

// ─── Permissions ─────────────────────────────────────────────────────────────

export async function getPermissionsForUser(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(permissions).where(eq(permissions.userId, userId));
}

export async function getPermissionsForFolder(folderId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(permissions).where(eq(permissions.folderId, folderId));
}

export async function getPermissionsForFile(fileId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(permissions).where(eq(permissions.fileId, fileId));
}

export async function checkFolderAccess(userId: number, folderId: number): Promise<boolean> {
  const db = await getDb();
  if (!db) return false;
  const result = await db.select().from(permissions).where(
    and(eq(permissions.userId, userId), eq(permissions.folderId, folderId), eq(permissions.canView, true))
  ).limit(1);
  return result.length > 0;
}

export async function checkFileAccess(userId: number, fileId: number): Promise<boolean> {
  const db = await getDb();
  if (!db) return false;
  const result = await db.select().from(permissions).where(
    and(eq(permissions.userId, userId), eq(permissions.fileId, fileId), eq(permissions.canView, true))
  ).limit(1);
  return result.length > 0;
}

export async function setFolderPermission(userId: number, folderId: number, canView: boolean) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const existing = await db.select().from(permissions).where(
    and(eq(permissions.userId, userId), eq(permissions.folderId, folderId))
  ).limit(1);
  if (existing.length > 0) {
    await db.update(permissions).set({ canView, updatedAt: new Date() }).where(eq(permissions.id, existing[0].id));
  } else {
    await db.insert(permissions).values({ userId, folderId, canView });
  }
}

export async function setFilePermission(userId: number, fileId: number, canView: boolean) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const existing = await db.select().from(permissions).where(
    and(eq(permissions.userId, userId), eq(permissions.fileId, fileId))
  ).limit(1);
  if (existing.length > 0) {
    await db.update(permissions).set({ canView, updatedAt: new Date() }).where(eq(permissions.id, existing[0].id));
  } else {
    await db.insert(permissions).values({ userId, fileId, canView });
  }
}

export async function removePermission(permissionId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(permissions).where(eq(permissions.id, permissionId));
}

// ─── Announcements ───────────────────────────────────────────────────────────

export async function getActiveAnnouncements() {
  const db = await getDb();
  if (!db) return [];
  const now = new Date();
  const all = await db.select().from(announcements)
    .where(eq(announcements.isActive, true))
    .orderBy(desc(announcements.isPinned), desc(announcements.createdAt));
  return all.filter(a => !a.expiresAt || a.expiresAt > now);
}

export async function getAllAnnouncements() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(announcements).orderBy(desc(announcements.isPinned), desc(announcements.createdAt));
}

export async function getAnnouncementById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(announcements).where(eq(announcements.id, id)).limit(1);
  return result[0];
}

export async function createAnnouncement(data: InsertAnnouncement) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(announcements).values(data);
  const insertId = (result as any)[0]?.insertId ?? (result as any).insertId;
  return getAnnouncementById(Number(insertId));
}

export async function updateAnnouncement(id: number, data: Partial<InsertAnnouncement>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(announcements).set({ ...data, updatedAt: new Date() }).where(eq(announcements.id, id));
}

export async function deleteAnnouncement(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(announcementAttachments).where(eq(announcementAttachments.announcementId, id));
  await db.delete(announcements).where(eq(announcements.id, id));
}

// ─── Announcement Attachments ────────────────────────────────────────────────

export async function getAttachmentsForAnnouncement(announcementId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(announcementAttachments).where(eq(announcementAttachments.announcementId, announcementId));
}

export async function createAnnouncementAttachment(data: InsertAnnouncementAttachment) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.insert(announcementAttachments).values(data);
}

export async function deleteAnnouncementAttachment(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(announcementAttachments).where(eq(announcementAttachments.id, id));
}

// ─── System Config ───────────────────────────────────────────────────────────

export async function getSystemConfig() {
  const db = await getDb();
  if (!db) return null;
  const result = await db.select().from(systemConfig).limit(1);
  return result[0] || null;
}

export async function updateSystemConfig(data: Partial<InsertSystemConfig>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const existing = await getSystemConfig();
  if (existing) {
    await db.update(systemConfig).set({ ...data, updatedAt: new Date() }).where(eq(systemConfig.id, existing.id));
  } else {
    await db.insert(systemConfig).values({ ...data, updatedAt: new Date() } as any);
  }
}

// ─── Permission Inheritance ──────────────────────────────────────────────────

/**
 * Obtiene todas las carpetas padre de una carpeta (incluyendo ella misma)
 */
export async function getFolderHierarchy(folderId: number): Promise<number[]> {
  const db = await getDb();
  if (!db) return [folderId];
  
  const hierarchy: number[] = [folderId];
  let currentId: number | null = folderId;
  
  while (currentId !== null) {
    const folder = await getFolderById(currentId);
    if (!folder || !folder.parentFolderId) break;
    hierarchy.push(folder.parentFolderId);
    currentId = folder.parentFolderId;
  }
  
  return hierarchy;
}

/**
 * Verifica si un usuario tiene acceso a una carpeta (incluyendo herencia de padres)
 */
export async function checkFolderAccessWithInheritance(userId: number, folderId: number): Promise<boolean> {
  const hierarchy = await getFolderHierarchy(folderId);
  const db = await getDb();
  if (!db) return false;
  
  // Buscar permiso en cualquiera de las carpetas de la jerarquía
  for (const id of hierarchy) {
    const result = await db.select().from(permissions).where(
      and(eq(permissions.userId, userId), eq(permissions.folderId, id), eq(permissions.canView, true))
    ).limit(1);
    if (result.length > 0) return true;
  }
  
  return false;
}


// ─── Fees (Cuotas) ───────────────────────────────────────────────────────────

export async function createFee(fee: InsertFee): Promise<number> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(fees).values(fee);
  // Get the last inserted ID
  const inserted = await db.select().from(fees).orderBy(desc(fees.id)).limit(1);
  return inserted[0]?.id || 0;
}

export async function getFeeById(feeId: number) {
  const db = await getDb();
  if (!db) return null;
  const result = await db.select().from(fees).where(eq(fees.id, feeId)).limit(1);
  return result.length > 0 ? result[0] : null;
}

export async function getUserFees(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(fees).where(eq(fees.userId, userId)).orderBy(desc(fees.dueDate));
}

export async function getAllFees() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(fees).orderBy(desc(fees.dueDate));
}

export async function updateFeeStatus(feeId: number, status: string, paidAt?: Date): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  const updateData: any = { status, updatedAt: new Date() };
  if (paidAt) updateData.paidAt = paidAt;
  
  await db.update(fees).set(updateData).where(eq(fees.id, feeId));
}

export async function updateFeeStripeId(feeId: number, stripePaymentIntentId: string): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(fees).set({ stripePaymentIntentId }).where(eq(fees.id, feeId));
}

export async function getFeeByStripePaymentIntentId(stripePaymentIntentId: string) {
  const db = await getDb();
  if (!db) return null;
  const result = await db.select().from(fees).where(eq(fees.stripePaymentIntentId, stripePaymentIntentId)).limit(1);
  return result.length > 0 ? result[0] : null;
}

export async function addFeeHistory(history: InsertFeeHistory): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.insert(feeHistory).values(history);
}

export async function getFeeHistory(feeId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(feeHistory).where(eq(feeHistory.feeId, feeId)).orderBy(desc(feeHistory.createdAt));
}
