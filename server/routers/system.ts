import { z } from "zod";
import { publicProcedure, router, superAdminProcedure } from "../_core/trpc";
import * as db from "../db";

export const systemRouter = router({
  // Public endpoint to get system configuration
  getConfig: publicProcedure.query(async () => {
    const config = await db.getSystemConfig();
    return config || { name: "Fraccionamiento", logo: null, favicon: null };
  }),

  // Super admin only: update system configuration
  updateConfig: superAdminProcedure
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
