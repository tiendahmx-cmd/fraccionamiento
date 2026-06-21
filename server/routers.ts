import { systemRouter as coreSystemRouter } from "./_core/systemRouter";
import { systemRouter } from "./routers/system";
import { authRouter } from "./routers/auth";
import { filesRouter } from "./routers/files";
import { announcementsRouter } from "./routers/announcements";
import { adminRouter } from "./routers/admin";
import { feesRouter } from "./routers/fees";
import { router } from "./_core/trpc";

export const appRouter = router({
  system: systemRouter,
  core: coreSystemRouter,
  auth: authRouter,
  files: filesRouter,
  announcements: announcementsRouter,
  admin: adminRouter,
  fees: feesRouter,
});

export type AppRouter = typeof appRouter;
