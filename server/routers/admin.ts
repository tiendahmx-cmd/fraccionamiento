import { z } from "zod";
import { TRPCError } from "@trpc/server";
import bcrypt from "bcryptjs";
import { protectedProcedure, router, adminProcedure, superAdminProcedure } from "../_core/trpc";
import * as db from "../db";

export const adminRouter = router({
  // ─── Users ─────────────────────────────────────────────────────────────────

  getUsers: adminProcedure.query(async () => {
    const users = await db.getAllUsers();
    // Never return passwordHash
    return users.map(({ passwordHash: _, ...u }) => u);
  }),

  createUser: adminProcedure
    .input(z.object({
      email: z.string().email("Email inválido"),
      name: z.string().min(1, "Nombre requerido"),
      password: z.string().min(8, "Mínimo 8 caracteres"),
      role: z.enum(["user", "admin", "moderator"]).default("user"),
    }))
    .mutation(async ({ input }) => {
      const existing = await db.getUserByEmail(input.email);
      if (existing) {
        throw new TRPCError({ code: "CONFLICT", message: "Ya existe un usuario con ese email" });
      }
      const passwordHash = await bcrypt.hash(input.password, 10);
      const user = await db.createUser({
        email: input.email,
        name: input.name,
        passwordHash,
        role: input.role,
      });
      if (!user) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Error al crear usuario" });
      const { passwordHash: _, ...safeUser } = user;
      return safeUser;
    }),

  updateUser: adminProcedure
    .input(z.object({
      userId: z.number(),
      name: z.string().min(1).optional(),
      email: z.string().email().optional(),
      role: z.enum(["user", "admin", "moderator"]).optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      if (input.userId === ctx.user.id && input.role === "user") {
        throw new TRPCError({ code: "BAD_REQUEST", message: "No puedes degradar tu propio rol" });
      }
      const { userId, ...data } = input;
      await db.updateUser(userId, data);
      return { success: true };
    }),

  resetPassword: adminProcedure
    .input(z.object({
      userId: z.number(),
      newPassword: z.string().min(8, "Mínimo 8 caracteres"),
    }))
    .mutation(async ({ input }) => {
      const passwordHash = await bcrypt.hash(input.newPassword, 10);
      await db.updateUser(input.userId, { passwordHash });
      return { success: true };
    }),

  setUserActive: adminProcedure
    .input(z.object({
      userId: z.number(),
      isActive: z.boolean(),
    }))
    .mutation(async ({ input, ctx }) => {
      if (input.userId === ctx.user.id && !input.isActive) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "No puedes desactivarte a ti mismo" });
      }
      await db.updateUser(input.userId, { isActive: input.isActive });
      return { success: true };
    }),

  // ─── Permissions ───────────────────────────────────────────────────────

  getFolderPermissions: adminProcedure
    .input(z.object({ folderId: z.number() }))
    .query(async ({ input }) => {
      return db.getPermissionsForFolder(input.folderId);
    }),

  getFilePermissions: adminProcedure
    .input(z.object({ fileId: z.number() }))
    .query(async ({ input }) => {
      return db.getPermissionsForFile(input.fileId);
    }),

  getUserPermissions: adminProcedure
    .input(z.object({ userId: z.number() }))
    .query(async ({ input }) => {
      return db.getPermissionsForUser(input.userId);
    }),

  setFolderPermission: adminProcedure
    .input(z.object({
      userId: z.number(),
      folderId: z.number(),
      canView: z.boolean(),
    }))
    .mutation(async ({ input }) => {
      await db.setFolderPermission(input.userId, input.folderId, input.canView);
      return { success: true };
    }),

  setFilePermission: adminProcedure
    .input(z.object({
      userId: z.number(),
      fileId: z.number(),
      canView: z.boolean(),
    }))
    .mutation(async ({ input }) => {
      await db.setFilePermission(input.userId, input.fileId, input.canView);
      return { success: true };
    }),

  removePermission: adminProcedure
    .input(z.object({ permissionId: z.number() }))
    .mutation(async ({ input }) => {
      await db.removePermission(input.permissionId);
      return { success: true };
    }),

  // ─── System Config (Super Admin Only) ───────────────────────────────────

  getSystemConfig: protectedProcedure.query(async () => {
    const config = await db.getSystemConfig();
    return config || { name: "Fraccionamiento", logo: null, favicon: null };
  }),

  updateSystemConfig: superAdminProcedure
    .input(z.object({
      name: z.string().min(1).max(255).optional(),
      logo: z.string().nullable().optional(), // Base64 or URL
      favicon: z.string().nullable().optional(), // Base64 or URL
    }))
    .mutation(async ({ input, ctx }) => {
      await db.updateSystemConfig({
        ...input,
        updatedBy: ctx.user.id,
      });
      return { success: true };
    }),
});
