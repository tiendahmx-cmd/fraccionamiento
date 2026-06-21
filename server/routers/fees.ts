import { z } from "zod";
import { TRPCError } from "@trpc/server";
import Stripe from "stripe";
import { protectedProcedure, adminProcedure, router } from "../_core/trpc";
import * as db from "../db";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || "", {
  apiVersion: "2026-05-27.dahlia" as any,
});

export const feesRouter = router({
  // ─── User endpoints ────────────────────────────────────────────────────────

  // Get user's fees
  getMyFees: protectedProcedure.query(async ({ ctx }) => {
    const userFees = await db.getUserFees(ctx.user.id);
    return userFees.map(fee => ({
      ...fee,
      amountFormatted: (fee.amount / 100).toFixed(2),
    }));
  }),

  // Create payment intent for a fee
  createPaymentIntent: protectedProcedure
    .input(z.object({ feeId: z.number() }))
    .mutation(async ({ input, ctx }) => {
      const fee = await db.getFeeById(input.feeId);
      if (!fee) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Cuota no encontrada" });
      }

      // Verify user owns this fee
      if (fee.userId !== ctx.user.id && ctx.user.role !== "admin") {
        throw new TRPCError({ code: "FORBIDDEN", message: "No tienes acceso a esta cuota" });
      }

      // Create Stripe payment intent
      const paymentIntent = await stripe.paymentIntents.create({
        amount: fee.amount,
        currency: fee.currency.toLowerCase(),
        metadata: {
          feeId: fee.id.toString(),
          userId: fee.userId.toString(),
          description: fee.description || "Cuota del fraccionamiento",
        },
      });

      // Store Stripe payment intent ID in database
      await db.updateFeeStripeId(fee.id, paymentIntent.id);

      return {
        clientSecret: paymentIntent.client_secret,
        amount: fee.amount,
        currency: fee.currency,
      };
    }),

  // Confirm payment (called after Stripe confirms payment)
  confirmPayment: protectedProcedure
    .input(z.object({ feeId: z.number(), stripePaymentIntentId: z.string() }))
    .mutation(async ({ input, ctx }) => {
      const fee = await db.getFeeById(input.feeId);
      if (!fee) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Cuota no encontrada" });
      }

      if (fee.userId !== ctx.user.id && ctx.user.role !== "admin") {
        throw new TRPCError({ code: "FORBIDDEN", message: "No tienes acceso a esta cuota" });
      }

      // Verify payment with Stripe
      const paymentIntent = await stripe.paymentIntents.retrieve(input.stripePaymentIntentId);

      if (paymentIntent.status === "succeeded") {
        const now = new Date();
        await db.updateFeeStatus(fee.id, "paid", now);
        await db.addFeeHistory({
          feeId: fee.id,
          action: "paid",
          previousStatus: fee.status,
          newStatus: "paid",
          changedBy: ctx.user.id,
        });
        return { success: true, status: "paid" };
      }

      return { success: false, status: paymentIntent.status };
    }),

  // ─── Admin endpoints ────────────────────────────────────────────────────────

  // Get all fees
  getAllFees: adminProcedure.query(async () => {
    const allFees = await db.getAllFees();
    return allFees.map(fee => ({
      ...fee,
      amountFormatted: (fee.amount / 100).toFixed(2),
    }));
  }),

  // Create a new fee
  createFee: adminProcedure
    .input(z.object({
      userId: z.number(),
      amount: z.number().min(50, "Mínimo $0.50 USD"),
      currency: z.string().default("USD"),
      description: z.string(),
      dueDate: z.date(),
    }))
    .mutation(async ({ input, ctx }) => {
      const user = await db.getUserById(input.userId);
      if (!user) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Usuario no encontrado" });
      }

      const feeId = await db.createFee({
        userId: input.userId,
        amount: input.amount,
        currency: input.currency,
        description: input.description,
        dueDate: input.dueDate,
        status: "pending",
        createdBy: ctx.user.id,
      });

      await db.addFeeHistory({
        feeId,
        action: "created",
        newStatus: "pending",
        changedBy: ctx.user.id,
      });

      return { success: true, feeId };
    }),

  // Cancel a fee
  cancelFee: adminProcedure
    .input(z.object({ feeId: z.number(), reason: z.string().optional() }))
    .mutation(async ({ input, ctx }) => {
      const fee = await db.getFeeById(input.feeId);
      if (!fee) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Cuota no encontrada" });
      }

      await db.updateFeeStatus(input.feeId, "cancelled");
      await db.addFeeHistory({
        feeId: input.feeId,
        action: "cancelled",
        previousStatus: fee.status,
        newStatus: "cancelled",
        notes: input.reason,
        changedBy: ctx.user.id,
      });

      return { success: true };
    }),

  // Get fee history
  getFeeHistory: adminProcedure
    .input(z.object({ feeId: z.number() }))
    .query(async ({ input }) => {
      return db.getFeeHistory(input.feeId);
    }),
});
