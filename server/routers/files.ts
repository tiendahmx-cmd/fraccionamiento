import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { protectedProcedure, router, moderatorProcedure, adminProcedure } from "../_core/trpc";
import { storagePut, storageGetSignedUrl } from "../storage";
import * as db from "../db";

export const filesRouter = router({
  // ─── Folders ───────────────────────────────────────────────────────────────

  getRootFolders: protectedProcedure.query(async ({ ctx }) => {
    const folders = await db.getRootFolders();
    if (ctx.user.role === "admin") return folders;
    // For regular users, filter by permission (with inheritance)
    const accessible = [];
    for (const folder of folders) {
      const hasAccess = await db.checkFolderAccessWithInheritance(ctx.user.id, folder.id);
      if (hasAccess) accessible.push(folder);
    }
    return accessible;
  }),

  getSubfolders: protectedProcedure
    .input(z.object({ parentFolderId: z.number() }))
    .query(async ({ input, ctx }) => {
      if (ctx.user.role !== "admin") {
        const hasAccess = await db.checkFolderAccessWithInheritance(ctx.user.id, input.parentFolderId);
        if (!hasAccess) throw new TRPCError({ code: "FORBIDDEN", message: "Sin acceso" });
      }
      const subfolders = await db.getSubfolders(input.parentFolderId);
      if (ctx.user.role === "admin") return subfolders;
      const accessible = [];
      for (const folder of subfolders) {
        const hasAccess = await db.checkFolderAccessWithInheritance(ctx.user.id, folder.id);
        if (hasAccess) accessible.push(folder);
      }
      return accessible;
    }),

  createFolder: adminProcedure
    .input(z.object({
      name: z.string().min(1, "Nombre requerido").max(255),
      description: z.string().optional(),
      parentFolderId: z.number().optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      const folder = await db.createFolder({
        name: input.name,
        description: input.description,
        parentFolderId: input.parentFolderId ?? null,
        createdBy: ctx.user.id,
      });
      return folder;
    }),

  updateFolder: moderatorProcedure
    .input(z.object({
      folderId: z.number(),
      name: z.string().min(1).max(255).optional(),
      description: z.string().optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      const folder = await db.getFolderById(input.folderId);
      if (!folder) throw new TRPCError({ code: "NOT_FOUND", message: "Carpeta no encontrada" });
      
      // Moderators can only edit existing folders, not create new ones
      const updates: any = {};
      if (input.name !== undefined) updates.name = input.name;
      if (input.description !== undefined) updates.description = input.description;
      if (Object.keys(updates).length > 0) {
        updates.updatedAt = new Date();
        await db.updateFolder(input.folderId, updates);
      }
      return db.getFolderById(input.folderId);
    }),

  deleteFolder: adminProcedure
    .input(z.object({ folderId: z.number() }))
    .mutation(async ({ input }) => {
      await db.deleteFolder(input.folderId);
      return { success: true };
    }),

  // ─── Files ─────────────────────────────────────────────────────────────────

  getFilesByFolder: protectedProcedure
    .input(z.object({ folderId: z.number() }))
    .query(async ({ input, ctx }) => {
      if (ctx.user.role !== "admin") {
        const hasAccess = await db.checkFolderAccessWithInheritance(ctx.user.id, input.folderId);
        if (!hasAccess) throw new TRPCError({ code: "FORBIDDEN", message: "Sin acceso a esta carpeta" });
      }
      const files = await db.getFilesByFolder(input.folderId);
      if (ctx.user.role === "admin") return files;
      // Filter by file-level permissions if any
      const accessible = [];
      for (const file of files) {
        const filePerms = await db.getPermissionsForFile(file.id);
        // If no file-level permissions exist, folder permission is enough
        if (filePerms.length === 0) {
          accessible.push(file);
        } else {
          const hasAccess = await db.checkFileAccess(ctx.user.id, file.id);
          if (hasAccess) accessible.push(file);
        }
      }
      return accessible;
    }),

  uploadFile: moderatorProcedure
    .input(z.object({
      folderId: z.number(),
      name: z.string().min(1),
      mimeType: z.string(),
      fileSize: z.number(),
      fileData: z.string(), // base64 encoded
    }))
    .mutation(async ({ input, ctx }) => {
      // Validate mime type
      const allowedMimes = [
        "application/pdf",
        "application/vnd.ms-excel",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      ];
      if (!allowedMimes.includes(input.mimeType)) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Tipo de archivo no permitido. Solo PDF, Excel y Word." });
      }

      // Verify folder exists
      const folder = await db.getFolderById(input.folderId);
      if (!folder) throw new TRPCError({ code: "NOT_FOUND", message: "Carpeta no encontrada" });

      // Upload to storage
      const fileBuffer = Buffer.from(input.fileData, "base64");
      const sanitizedName = input.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const fileKey = `files/${input.folderId}/${Date.now()}_${sanitizedName}`;
      const { key } = await storagePut(fileKey, fileBuffer, input.mimeType);

      const file = await db.createFile({
        name: input.name,
        folderId: input.folderId,
        fileKey: key,
        mimeType: input.mimeType,
        fileSize: input.fileSize,
        uploadedBy: ctx.user.id,
      });

      return file;
    }),

  deleteFile: moderatorProcedure
    .input(z.object({ fileId: z.number() }))
    .mutation(async ({ input }) => {
      const file = await db.getFileById(input.fileId);
      if (!file) throw new TRPCError({ code: "NOT_FOUND", message: "Archivo no encontrado" });
      await db.deleteFile(input.fileId);
      return { success: true };
    }),

  // Get a presigned URL for viewing (time-limited, no download headers)
  getFileViewUrl: protectedProcedure
    .input(z.object({ fileId: z.number() }))
    .query(async ({ input, ctx }) => {
      const file = await db.getFileById(input.fileId);
      if (!file) throw new TRPCError({ code: "NOT_FOUND", message: "Archivo no encontrado" });

      if (ctx.user.role !== "admin") {
        const folderAccess = await db.checkFolderAccessWithInheritance(ctx.user.id, file.folderId);
        const filePerms = await db.getPermissionsForFile(file.id);
        if (filePerms.length > 0) {
          const fileAccess = await db.checkFileAccess(ctx.user.id, file.id);
          if (!fileAccess) throw new TRPCError({ code: "FORBIDDEN", message: "Sin acceso a este archivo" });
        } else if (!folderAccess) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Sin acceso a este archivo" });
        }
      }

      // Return proxy URL - server will fetch from S3 and stream inline
      // This ensures S3 URLs are NEVER exposed to the client
      return {
        url: `/api/files/view/${file.id}`,
        name: file.name,
        mimeType: file.mimeType,
        fileSize: file.fileSize,
      };
    }),
});
