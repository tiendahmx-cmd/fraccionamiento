import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { protectedProcedure, router, moderatorProcedure, adminProcedure } from "../_core/trpc";
import * as db from "../db";

export const announcementsRouter = router({
  // All authenticated users can see active announcements
  getActive: protectedProcedure.query(async () => {
    return db.getActiveAnnouncements();
  }),

  // Admin can see all (including inactive/expired)
  getAll: adminProcedure.query(async () => {
    return db.getAllAnnouncements();
  }),

  create: moderatorProcedure
    .input(z.object({
      title: z.string().min(1, "Título requerido").max(255),
      content: z.string().min(1, "Contenido requerido"),
      isPinned: z.boolean().default(false),
      expiresAt: z.string().optional(), // ISO date string
      attachmentFileId: z.number().optional(), // File ID to attach
    }))
    .mutation(async ({ input, ctx }) => {
      const announcement = await db.createAnnouncement({
        title: input.title,
        content: input.content,
        createdBy: ctx.user.id,
        isPinned: input.isPinned,
        isActive: true,
        expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
      });

      // Attach file if provided
      if (input.attachmentFileId && announcement) {
        const file = await db.getFileById(input.attachmentFileId);
        if (!file) throw new TRPCError({ code: "NOT_FOUND", message: "Archivo no encontrado" });
        
        await db.createAnnouncementAttachment({
          announcementId: announcement.id,
          fileId: input.attachmentFileId,
          uploadedBy: ctx.user.id,
        });
      }

      return announcement;
    }),

  update: moderatorProcedure
    .input(z.object({
      id: z.number(),
      title: z.string().min(1).max(255).optional(),
      content: z.string().min(1).optional(),
      isPinned: z.boolean().optional(),
      isActive: z.boolean().optional(),
      expiresAt: z.string().nullable().optional(),
      attachmentFileId: z.number().nullable().optional(), // null to remove, number to set
    }))
    .mutation(async ({ input, ctx }) => {
      const announcement = await db.getAnnouncementById(input.id);
      if (!announcement) throw new TRPCError({ code: "NOT_FOUND", message: "Aviso no encontrado" });

      const { id, expiresAt, attachmentFileId, ...rest } = input;
      await db.updateAnnouncement(id, {
        ...rest,
        ...(expiresAt !== undefined ? { expiresAt: expiresAt ? new Date(expiresAt) : null } : {}),
      });

      // Handle attachment changes
      if (attachmentFileId !== undefined) {
        // Remove existing attachments
        const existing = await db.getAttachmentsForAnnouncement(id);
        for (const att of existing) {
          await db.deleteAnnouncementAttachment(att.id);
        }

        // Add new attachment if provided
        if (attachmentFileId !== null) {
          const file = await db.getFileById(attachmentFileId);
          if (!file) throw new TRPCError({ code: "NOT_FOUND", message: "Archivo no encontrado" });
          
          await db.createAnnouncementAttachment({
            announcementId: id,
            fileId: attachmentFileId,
            uploadedBy: ctx.user.id,
          });
        }
      }

      return { success: true };
    }),

  delete: moderatorProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input }) => {
      await db.deleteAnnouncement(input.id);
      return { success: true };
    }),

  // Get attachments for an announcement
  getAttachments: protectedProcedure
    .input(z.object({ announcementId: z.number() }))
    .query(async ({ input, ctx }) => {
      const announcement = await db.getAnnouncementById(input.announcementId);
      if (!announcement) throw new TRPCError({ code: "NOT_FOUND", message: "Aviso no encontrado" });

      const attachments = await db.getAttachmentsForAnnouncement(input.announcementId);
      const files = [];

      for (const att of attachments) {
        const file = await db.getFileById(att.fileId);
        if (file) {
          // Check access
          if (ctx.user.role === "admin") {
            files.push(file);
          } else {
            const folderAccess = await db.checkFolderAccessWithInheritance(ctx.user.id, file.folderId);
            if (folderAccess) files.push(file);
          }
        }
      }

      return files;
    }),
});
