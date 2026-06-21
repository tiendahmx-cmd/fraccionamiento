import { describe, expect, it, vi, beforeEach } from "vitest";
import { appRouter } from "./routers";
import { COOKIE_NAME } from "../shared/const";
import type { TrpcContext } from "./_core/context";

type AuthenticatedUser = NonNullable<TrpcContext["user"]>;

function createCtx(user?: Partial<AuthenticatedUser>): { ctx: TrpcContext; cookies: { set: any[]; cleared: any[] } } {
  const cookies = { set: [] as any[], cleared: [] as any[] };
  const defaultUser: AuthenticatedUser = {
    id: 1,
    openId: "test-user",
    email: "test@example.com",
    name: "Test User",
    loginMethod: "local",
    role: "user",
    isActive: true,
    passwordHash: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    lastSignedIn: new Date(),
  };
  const ctx: TrpcContext = {
    user: user ? { ...defaultUser, ...user } : defaultUser,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: {
      cookie: (name: string, value: string, opts: any) => cookies.set.push({ name, value, opts }),
      clearCookie: (name: string, opts: any) => cookies.cleared.push({ name, opts }),
    } as any,
  };
  return { ctx, cookies };
}

function createPublicCtx(): { ctx: TrpcContext; cookies: { set: any[]; cleared: any[] } } {
  const cookies = { set: [] as any[], cleared: [] as any[] };
  const ctx: TrpcContext = {
    user: null,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: {
      cookie: (name: string, value: string, opts: any) => cookies.set.push({ name, value, opts }),
      clearCookie: (name: string, opts: any) => cookies.cleared.push({ name, opts }),
    } as any,
  };
  return { ctx, cookies };
}

describe("auth.me", () => {
  it("returns null when not authenticated", async () => {
    const { ctx } = createPublicCtx();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.auth.me();
    expect(result).toBeNull();
  });

  it("returns user when authenticated", async () => {
    const { ctx } = createCtx({ email: "user@test.com", name: "Test" });
    const caller = appRouter.createCaller(ctx);
    const result = await caller.auth.me();
    expect(result).not.toBeNull();
    expect(result?.email).toBe("user@test.com");
  });
});

describe("auth.logout", () => {
  it("clears session cookie and returns success", async () => {
    const { ctx, cookies } = createCtx();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.auth.logout();
    expect(result.success).toBe(true);
    expect(cookies.cleared).toHaveLength(1);
    expect(cookies.cleared[0].name).toBe(COOKIE_NAME);
    expect(cookies.cleared[0].opts.maxAge).toBe(-1);
  });
});

describe("admin procedures - role guard", () => {
  it("throws FORBIDDEN for non-admin users on getUsers", async () => {
    const { ctx } = createCtx({ role: "user" });
    const caller = appRouter.createCaller(ctx);
    await expect(caller.admin.getUsers()).rejects.toThrow();
  });

  it("throws FORBIDDEN for non-admin on createUser", async () => {
    const { ctx } = createCtx({ role: "user" });
    const caller = appRouter.createCaller(ctx);
    await expect(
      caller.admin.createUser({ email: "x@x.com", name: "X", password: "12345678", role: "user" })
    ).rejects.toThrow();
  });
});

describe("files procedures - role guard", () => {
  it("throws FORBIDDEN for non-admin on createFolder", async () => {
    const { ctx } = createCtx({ role: "user" });
    const caller = appRouter.createCaller(ctx);
    await expect(caller.files.createFolder({ name: "Test" })).rejects.toThrow();
  });

  it("throws FORBIDDEN for non-admin on uploadFile", async () => {
    const { ctx } = createCtx({ role: "user" });
    const caller = appRouter.createCaller(ctx);
    await expect(
      caller.files.uploadFile({ folderId: 1, name: "test.pdf", mimeType: "application/pdf", fileSize: 100, fileData: "" })
    ).rejects.toThrow();
  });

  it("throws FORBIDDEN for non-admin on deleteFile", async () => {
    const { ctx } = createCtx({ role: "user" });
    const caller = appRouter.createCaller(ctx);
    await expect(caller.files.deleteFile({ fileId: 1 })).rejects.toThrow();
  });
});

describe("announcements procedures - role guard", () => {
  it("throws FORBIDDEN for non-admin on create announcement", async () => {
    const { ctx } = createCtx({ role: "user" });
    const caller = appRouter.createCaller(ctx);
    await expect(
      caller.announcements.create({ title: "Test", content: "Content", isPinned: false })
    ).rejects.toThrow();
  });

  it("throws FORBIDDEN for non-admin on delete announcement", async () => {
    const { ctx } = createCtx({ role: "user" });
    const caller = appRouter.createCaller(ctx);
    await expect(caller.announcements.delete({ id: 1 })).rejects.toThrow();
  });
});
