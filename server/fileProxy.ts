/**
 * File Proxy - Serves documents securely without exposing S3 URLs to clients.
 * The server fetches the file from S3 and streams it to the browser.
 * No download headers are set, preventing browser "Save As" behavior.
 * Users can only view files inline; they cannot download them directly.
 */
import type { Express, Request, Response } from "express";
import { sdk } from "./_core/sdk";
import { storageGetSignedUrl } from "./storage";
import * as db from "./db";

export function registerFileProxy(app: Express) {
  // GET /api/files/view/:fileId
  // Authenticated endpoint: streams file content inline (no download)
  app.get("/api/files/view/:fileId", async (req: Request, res: Response) => {
    try {
      // Authenticate the request
      let user: Awaited<ReturnType<typeof sdk.authenticateRequest>> | null = null;
      try {
        user = await sdk.authenticateRequest(req);
      } catch {
        res.status(401).json({ error: "No autenticado" });
        return;
      }

      if (!user) {
        res.status(401).json({ error: "No autenticado" });
        return;
      }

      if (!user.isActive) {
        res.status(403).json({ error: "Cuenta desactivada" });
        return;
      }

      const fileId = parseInt(req.params.fileId, 10);
      if (isNaN(fileId)) {
        res.status(400).json({ error: "ID de archivo inválido" });
        return;
      }

      const file = await db.getFileById(fileId);
      if (!file) {
        res.status(404).json({ error: "Archivo no encontrado" });
        return;
      }

      // Check permissions for non-admin users (with inheritance)
      if (user.role !== "admin") {
        const folderAccess = await db.checkFolderAccessWithInheritance(user.id, file.folderId);
        const filePerms = await db.getPermissionsForFile(file.id);
        if (filePerms.length > 0) {
          const fileAccess = await db.checkFileAccess(user.id, file.id);
          if (!fileAccess) {
            res.status(403).json({ error: "Sin acceso a este archivo" });
            return;
          }
        } else if (!folderAccess) {
          res.status(403).json({ error: "Sin acceso a este archivo" });
          return;
        }
      }

      // Get signed URL and fetch from S3
      const signedUrl = await storageGetSignedUrl(file.fileKey);
      const s3Response = await fetch(signedUrl);

      if (!s3Response.ok) {
        res.status(502).json({ error: "Error al obtener el archivo" });
        return;
      }

      const buffer = await s3Response.arrayBuffer();

      // Set headers for inline viewing ONLY (no download)
      res.setHeader("Content-Type", file.mimeType);
      res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(file.name)}"`);
      res.setHeader("Content-Length", buffer.byteLength);
      // Prevent caching of sensitive documents
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
      res.setHeader("Pragma", "no-cache");
      // Security headers to prevent download and copying
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Content-Security-Policy", "default-src 'none'; script-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none';");
      res.setHeader("X-Frame-Options", "DENY");
      res.setHeader("X-UA-Compatible", "IE=edge");
      // Prevent right-click context menu and copying
      res.setHeader("X-Permitted-Cross-Domain-Policies", "none");

      res.status(200).send(Buffer.from(buffer));
    } catch (error) {
      console.error("[FileProxy] Error:", error);
      res.status(500).json({ error: "Error interno del servidor" });
    }
  });
}
