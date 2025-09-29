import express from "express";
import { runNotificationCheck } from "../services/scheduler";
import { checkExpiringCertificates } from "../services/notification";

export const notificationRouter = express.Router();

// Manual trigger for certificate expiration check (original endpoint)
notificationRouter.post(
  "/check-expiring-certificates",
  async (req, res) => {
    if (!req.isAuthenticated()) {
      return res.status(401).json({
        ok: false,
        message: "Not authenticated"
      });
    }

    // Only allow master_admin or company_admin to trigger the check
    if (req.user.role !== "master_admin" && req.user.role !== "company_admin") {
      return res.status(403).json({
        ok: false,
        message: "Not authorized to perform this action"
      });
    }

    try {
      await runNotificationCheck();
      res.json({
        ok: true,
        message: "Certificate expiration check completed successfully"
      });
    } catch (error) {
      console.error("Error running certificate expiration check:", error);
      res.status(500).json({
        ok: false,
        message: "Failed to run certificate expiration check",
        error: error instanceof Error ? error.message : "Unknown error"
      });
    }
  }
);

// New endpoint for the UI's manual certificate check button
notificationRouter.post(
  "/check-certificates",
  async (req, res) => {
    if (!req.isAuthenticated()) {
      return res.status(401).json({
        ok: false,
        message: "Not authenticated"
      });
    }

    // Only allow master_admin or company_admin to trigger the check
    if (req.user.role !== "master_admin" && req.user.role !== "company_admin") {
      return res.status(403).json({
        ok: false,
        message: "Not authorized to perform this action"
      });
    }

    try {
      const result = await checkExpiringCertificates();
      const notificationsCount = result.personalNotifications + result.companyNotifications;
      
      res.json({
        ok: true,
        message: "Certificate expiration check completed successfully",
        notificationsCount,
        details: {
          personalNotifications: result.personalNotifications,
          companyNotifications: result.companyNotifications
        }
      });
    } catch (error) {
      console.error("Error running certificate expiration check:", error);
      res.status(500).json({
        ok: false,
        message: "Failed to run certificate expiration check",
        error: error instanceof Error ? error.message : "Unknown error"
      });
    }
  }
);