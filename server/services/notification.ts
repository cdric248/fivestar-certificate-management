import { db } from "@db";
import { 
  certificates, 
  users, 
  notificationSettings, 
  certificationOfferings,
  companyNotificationSettings,
  companies
} from "@db/schema";
import { eq, and, gt, lt, isNull, sql, inArray } from "drizzle-orm";
import { sendEmail, sendExpirationNotifications } from "../email";

export async function checkExpiringCertificates() {
  try {
    const today = new Date();
    let result = {
      personalNotifications: 0,
      companyNotifications: 0
    };

    // First handle individual user notifications
    const personalCount = await checkUserNotifications(today);
    result.personalNotifications = personalCount;

    // Then handle company-level notifications
    const companyCount = await checkCompanyNotifications(today);
    result.companyNotifications = companyCount;

    return result;
  } catch (error) {
    console.error("Error in checkExpiringCertificates:", error);
    return {
      personalNotifications: 0,
      companyNotifications: 0,
      error: error
    };
  }
}

async function checkUserNotifications(today: Date): Promise<number> {
  try {
    // Get all active notification settings
    const userSettings = await db
      .select()
      .from(notificationSettings)
      .where(
        and(
          eq(notificationSettings.enabled, true),
          eq(notificationSettings.emailNotifications, true)
        )
      );

    let notificationsSent = 0;

    for (const settings of userSettings) {
      const reminderDays = settings.reminderDays;

      // Calculate the date range for each reminder threshold
      const expiryRanges = reminderDays.map(days => {
        const futureDate = new Date(today);
        futureDate.setDate(futureDate.getDate() + days);
        return {
          start: new Date(futureDate.setHours(0, 0, 0, 0)),
          end: new Date(futureDate.setHours(23, 59, 59, 999)),
          days
        };
      });

      // Use a simpler approach without the sql template literal for now
      const expiringCertificates = await db
        .select({
          certificate: certificates,
          user: users
        })
        .from(certificates)
        .innerJoin(users, eq(certificates.userId, users.id))
        .where(
          and(
            eq(certificates.userId, settings.userId),
            eq(certificates.status, "active"),
            gt(certificates.expiryDate, today.toISOString()),
            isNull(certificates.expiryDate).not()
          )
        );

      // Filter in JS for specific days
      const filteredCerts = expiringCertificates.filter(cert => {
        const expiryDate = new Date(cert.certificate.expiryDate);
        return settings.reminderDays.some(days => {
          const futureDate = new Date(today);
          futureDate.setDate(futureDate.getDate() + days);
          return (
            expiryDate.getFullYear() === futureDate.getFullYear() &&
            expiryDate.getMonth() === futureDate.getMonth() &&
            expiryDate.getDate() === futureDate.getDate()
          );
        });
      });

      if (filteredCerts.length > 0) {
        const user = filteredCerts[0].user;
        const certs = filteredCerts.map(ec => ec.certificate);

        try {
          // Send notification email
          const subject = `Certificate Expiration Reminder`;
          const text = `Dear ${user.firstName},\n\nYou have ${certs.length} certificate(s) expiring soon. Please renew them before they expire.\n\nBest regards,\nCertificate Management System`;
          const html = `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
              <h2>Certificate Expiration Reminder</h2>
              <p>Dear ${user.firstName},</p>
              <p>You have ${certs.length} certificate(s) expiring soon. Please renew them before they expire.</p>
              <p>Best regards,<br>Certificate Management System</p>
            </div>
          `;
          if (user.email) {
            await sendEmail(user.email, subject, text, html);
          }

          // Update last notified timestamp
          await db
            .update(notificationSettings)
            .set({
              lastNotified: new Date(),
              updatedAt: new Date()
            })
            .where(eq(notificationSettings.id, settings.id));

          console.log(`Successfully sent notification to user ${user.username} for ${certs.length} expiring certificates`);
          
          // Count this notification
          notificationsSent++;
        } catch (error) {
          console.error(`Failed to send notification to user ${user.username}:`, error);
        }
      }
    }
    
    return notificationsSent;
  } catch (error) {
    console.error("Error in checkUserNotifications:", error);
    return 0;
  }
}

async function checkCompanyNotifications(today: Date): Promise<number> {
  try {
    // Get all active company notification settings
    const companySettings = await db
      .select()
      .from(companyNotificationSettings)
      .where(
        and(
          eq(companyNotificationSettings.enabled, true),
          eq(companyNotificationSettings.emailNotifications, true)
        )
      );

    let notificationsSent = 0;

    for (const settings of companySettings) {
      try {
        // Get company info
        const [company] = await db
          .select()
          .from(companies)
          .where(eq(companies.id, settings.companyId))
          .limit(1);

        if (!company) continue;

        // Get company admin users
        const admins = await db
          .select()
          .from(users)
          .where(
            and(
              eq(users.companyId, company.id),
              eq(users.role, "company_admin"),
              eq(users.active, true)
            )
          );

        if (admins.length === 0) continue;

        // Use a simpler approach without the complex SQL template
        const expiringCertificates = await db
          .select({
            certificate: certificates,
            user: users,
            offering: certificationOfferings
          })
          .from(certificates)
          .innerJoin(users, eq(certificates.userId, users.id))
          .innerJoin(certificationOfferings, eq(certificates.offeringId, certificationOfferings.id))
          .where(
            and(
              eq(users.companyId, company.id),
              eq(certificates.status, "active"),
              gt(certificates.expiryDate, today.toISOString()),
              isNull(certificates.expiryDate).not()
            )
          );

        // Filter in JS for specific days
        const filteredCerts = expiringCertificates.filter(cert => {
          const expiryDate = new Date(cert.certificate.expiryDate);
          return settings.reminderDays.some(days => {
            const futureDate = new Date(today);
            futureDate.setDate(futureDate.getDate() + days);
            return (
              expiryDate.getFullYear() === futureDate.getFullYear() &&
              expiryDate.getMonth() === futureDate.getMonth() &&
              expiryDate.getDate() === futureDate.getDate()
            );
          });
        });

        if (filteredCerts.length > 0) {
          // Use the new sendExpirationNotifications function which handles company notifications
          await sendExpirationNotifications();

          // Update last notified timestamp
          await db
            .update(companyNotificationSettings)
            .set({
              lastNotified: new Date(),
              updatedAt: new Date()
            })
            .where(eq(companyNotificationSettings.id, settings.id));

          console.log(`Successfully sent company notifications for ${company.name}`);
          
          // Count this notification
          notificationsSent++;
        }
      } catch (error) {
        console.error(`Failed to process company notifications:`, error);
      }
    }
    
    return notificationsSent;
  } catch (error) {
    console.error("Error in checkCompanyNotifications:", error);
    return 0;
  }
}