import type { Express } from "express";
import { eq, and, or, sql, count, desc, asc, isNull } from "drizzle-orm";
import { 
  users, 
  companies, 
  certificates, 
  certificationOfferings, 
  activityLogs,
  companyNotificationSettings
} from "@db/schema";
import { db } from "@db";

// Simplified Power BI API with working queries
export function setupPowerBIAPI(app: Express) {
  
  // Enhanced authentication middleware supporting both session and basic auth
  const requireAuth = async (req: any, res: any, next: any) => {
    // Try session authentication first
    if (req.isAuthenticated()) {
      return next();
    }

    // Try basic authentication for Power BI
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Basic ')) {
      try {
        const base64Credentials = authHeader.split(' ')[1];
        const credentials = Buffer.from(base64Credentials, 'base64').toString('ascii');
        const [employeeNumber, password] = credentials.split(':');

        if (!employeeNumber || !password) {
          return res.status(401).json({ 
            error: "Invalid basic authentication format" 
          });
        }

        // Find user by employee number
        const [user] = await db
          .select()
          .from(users)
          .where(eq(users.employeeNumber, employeeNumber))
          .limit(1);

        if (!user || !user.active || !user.approved) {
          return res.status(401).json({ 
            error: "Invalid credentials or inactive account" 
          });
        }

        // Verify password (assuming bcrypt is used)
        const bcrypt = require('bcryptjs');
        const isValidPassword = await bcrypt.compare(password, user.password);
        
        if (!isValidPassword) {
          return res.status(401).json({ 
            error: "Invalid credentials" 
          });
        }

        // Attach user to request for authorization
        req.user = user;
        return next();

      } catch (error) {
        console.error('Basic auth error:', error);
        return res.status(401).json({ 
          error: "Authentication failed" 
        });
      }
    }

    return res.status(401).json({ 
      error: "Authentication required for Power BI data access. Use session login or Basic auth with employee number and password." 
    });
  };

  // 1. Companies Overview
  app.get("/api/powerbi/companies", requireAuth, async (req, res) => {
    try {
      const user = req.user;
      if (!user) {
        return res.status(401).json({ error: "User not authenticated" });
      }

      let companiesData;
      
      // Apply company filter for non-master admins
      if (user.role !== "master_admin" && user.companyId) {
        companiesData = await db
          .select({
            companyId: companies.id,
            companyName: companies.name,
            address: companies.address,
            phone: companies.phone,
            createdAt: companies.createdAt
          })
          .from(companies)
          .where(eq(companies.id, user.companyId));
      } else {
        companiesData = await db
          .select({
            companyId: companies.id,
            companyName: companies.name,
            address: companies.address,
            phone: companies.phone,
            createdAt: companies.createdAt
          })
          .from(companies);
      }


      
      // Get employee and certificate counts separately for each company
      const enrichedData = await Promise.all(
        companiesData.map(async (company) => {
          const [employeeCount] = await db
            .select({ count: count() })
            .from(users)
            .where(eq(users.companyId, company.companyId));

          const [certificateCount] = await db
            .select({ count: count() })
            .from(certificates)
            .leftJoin(users, eq(certificates.userId, users.id))
            .where(eq(users.companyId, company.companyId));

          const [activeCertCount] = await db
            .select({ count: count() })
            .from(certificates)
            .leftJoin(users, eq(certificates.userId, users.id))
            .where(and(
              eq(users.companyId, company.companyId),
              eq(certificates.status, 'active')
            ));

          return {
            ...company,
            employeeCount: employeeCount.count,
            certificateCount: certificateCount.count,
            activeCertificateCount: activeCertCount.count
          };
        })
      );
      
      res.json({
        success: true,
        data: enrichedData,
        metadata: {
          endpoint: "companies",
          generatedAt: new Date().toISOString(),
          recordCount: enrichedData.length
        }
      });
    } catch (error) {
      console.error("Power BI Companies API error:", error);
      res.status(500).json({ 
        error: "Internal server error",
        message: "Failed to fetch companies data"
      });
    }
  });

  // 2. Employees Data
  app.get("/api/powerbi/employees", requireAuth, async (req, res) => {
    try {
      let query = db
        .select({
          employeeId: users.id,
          firstName: users.firstName,
          lastName: users.lastName,
          employeeNumber: users.employeeNumber,
          email: users.email,
          jobTitle: users.jobTitle,
          role: users.role,
          active: users.active,
          approved: users.approved,
          createdAt: users.createdAt,
          companyId: users.companyId
        })
        .from(users)
        .leftJoin(companies, eq(users.companyId, companies.id));

      // Apply company filter
      if (req.user.role !== "master_admin" && req.user.companyId) {
        query = query.where(eq(users.companyId, req.user.companyId));
      } else if (req.query.companyId) {
        query = query.where(eq(users.companyId, parseInt(req.query.companyId as string)));
      }

      const employeesData = await query;
      
      res.json({
        success: true,
        data: employeesData,
        metadata: {
          endpoint: "employees",
          generatedAt: new Date().toISOString(),
          recordCount: employeesData.length
        }
      });
    } catch (error) {
      console.error("Power BI Employees API error:", error);
      res.status(500).json({ 
        error: "Internal server error",
        message: "Failed to fetch employees data"
      });
    }
  });

  // 3. Certificates Data
  app.get("/api/powerbi/certificates", requireAuth, async (req, res) => {
    try {
      let query = db
        .select({
          certificateId: certificates.id,
          userId: certificates.userId,
          offeringId: certificates.offeringId,
          status: certificates.status,
          issuedDate: certificates.issuedDate,
          expiryDate: certificates.expiryDate,
          description: certificates.description,
          isExternal: certificates.isExternal,
          issuingOrganization: certificates.issuingOrganization,
          trainingSessionId: certificates.trainingSessionId,
          trainingSessionName: certificates.trainingSessionName,
          createdAt: certificates.createdAt,
          employeeFirstName: users.firstName,
          employeeLastName: users.lastName,
          employeeNumber: users.employeeNumber,
          employeeEmail: users.email,
          companyId: users.companyId,
          offeringName: certificationOfferings.name,
          offeringCategory: certificationOfferings.category,
          offeringValidityPeriod: certificationOfferings.validityPeriod
        })
        .from(certificates)
        .leftJoin(users, eq(certificates.userId, users.id))
        .leftJoin(certificationOfferings, eq(certificates.offeringId, certificationOfferings.id));

      // Apply company filter
      if (req.user.role !== "master_admin" && req.user.companyId) {
        query = query.where(eq(users.companyId, req.user.companyId));
      } else if (req.query.companyId) {
        query = query.where(eq(users.companyId, parseInt(req.query.companyId as string)));
      }

      const certificatesData = await query.orderBy(desc(certificates.createdAt));
      
      // Add calculated fields
      const enrichedData = certificatesData.map(cert => ({
        ...cert,
        daysUntilExpiry: cert.expiryDate ? 
          Math.ceil((new Date(cert.expiryDate).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24)) : 
          null,
        expiringSoon: cert.expiryDate ? 
          new Date(cert.expiryDate).getTime() <= new Date().getTime() + (30 * 24 * 60 * 60 * 1000) : 
          false
      }));
      
      res.json({
        success: true,
        data: enrichedData,
        metadata: {
          endpoint: "certificates",
          generatedAt: new Date().toISOString(),
          recordCount: enrichedData.length
        }
      });
    } catch (error) {
      console.error("Power BI Certificates API error:", error);
      res.status(500).json({ 
        error: "Internal server error",
        message: "Failed to fetch certificates data"
      });
    }
  });

  // 4. Certification Offerings
  app.get("/api/powerbi/certification-offerings", requireAuth, async (req, res) => {
    try {
      let query = db
        .select({
          offeringId: certificationOfferings.id,
          name: certificationOfferings.name,
          description: certificationOfferings.description,
          validityPeriod: certificationOfferings.validityPeriod,
          requirements: certificationOfferings.requirements,
          category: certificationOfferings.category,
          createdAt: certificationOfferings.createdAt,
          createdBy: certificationOfferings.createdBy,
          companyId: certificationOfferings.companyId
        })
        .from(certificationOfferings);

      // Apply company filter
      if (req.user.role !== "master_admin" && req.user.companyId) {
        query = query.where(
          or(
            eq(certificationOfferings.companyId, req.user.companyId),
            isNull(certificationOfferings.companyId)
          )
        );
      } else if (req.query.companyId) {
        query = query.where(eq(certificationOfferings.companyId, parseInt(req.query.companyId as string)));
      }

      const offeringsData = await query;
      
      res.json({
        success: true,
        data: offeringsData,
        metadata: {
          endpoint: "certification-offerings",
          generatedAt: new Date().toISOString(),
          recordCount: offeringsData.length
        }
      });
    } catch (error) {
      console.error("Power BI Certification Offerings API error:", error);
      res.status(500).json({ 
        error: "Internal server error",
        message: "Failed to fetch certification offerings data"
      });
    }
  });

  // 5. Activity Logs (limited to last 6 months for performance)
  app.get("/api/powerbi/activity-logs", requireAuth, async (req, res) => {
    try {
      const sixMonthsAgo = new Date();
      sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
      
      const startDate = req.query.startDate ? new Date(req.query.startDate as string) : sixMonthsAgo;
      const endDate = req.query.endDate ? new Date(req.query.endDate as string) : new Date();
      
      let query = db
        .select({
          logId: activityLogs.id,
          userId: activityLogs.userId,
          employeeNumber: activityLogs.employeeNumber,
          action: activityLogs.action,
          resourceType: activityLogs.resourceType,
          resourceId: activityLogs.resourceId,
          details: activityLogs.details,
          ipAddress: activityLogs.ipAddress,
          timestamp: activityLogs.timestamp,
          companyId: activityLogs.companyId
        })
        .from(activityLogs)
        .where(
          and(
            sql`${activityLogs.timestamp} >= ${startDate}`,
            sql`${activityLogs.timestamp} <= ${endDate}`
          )
        );

      // Apply company filter for non-master admins
      if (req.user.role !== "master_admin" && req.user.companyId) {
        query = query.where(
          and(
            sql`${activityLogs.timestamp} >= ${startDate}`,
            sql`${activityLogs.timestamp} <= ${endDate}`,
            or(
              eq(activityLogs.companyId, req.user.companyId),
              isNull(activityLogs.companyId)
            )
          )
        );
      }

      const logsData = await query.orderBy(desc(activityLogs.timestamp));
      
      res.json({
        success: true,
        data: logsData,
        metadata: {
          endpoint: "activity-logs",
          generatedAt: new Date().toISOString(),
          recordCount: logsData.length,
          dateRange: {
            startDate: startDate.toISOString(),
            endDate: endDate.toISOString()
          }
        }
      });
    } catch (error) {
      console.error("Power BI Activity Logs API error:", error);
      res.status(500).json({ 
        error: "Internal server error",
        message: "Failed to fetch activity logs data"
      });
    }
  });

  // 6. Data Dictionary/Metadata
  app.get("/api/powerbi/metadata", requireAuth, async (req, res) => {
    try {
      const endpoints = {
        "/api/powerbi/companies": {
          description: "Company overview with employee and certificate statistics",
          fields: [
            "companyId", "companyName", "address", "phone", "createdAt",
            "employeeCount", "certificateCount", "activeCertificateCount"
          ]
        },
        "/api/powerbi/employees": {
          description: "Employee information",
          queryParameters: ["companyId (for master admin)"],
          fields: [
            "employeeId", "firstName", "lastName", "employeeNumber", "email",
            "jobTitle", "role", "active", "approved", "createdAt", "companyId"
          ]
        },
        "/api/powerbi/certificates": {
          description: "Certificate data with expiry calculations",
          queryParameters: ["companyId (for master admin)"],
          fields: [
            "certificateId", "userId", "offeringId", "status", "issuedDate",
            "expiryDate", "description", "isExternal", "issuingOrganization",
            "employeeFirstName", "employeeLastName", "employeeNumber",
            "offeringName", "offeringCategory", "daysUntilExpiry", "expiringSoon"
          ]
        },
        "/api/powerbi/certification-offerings": {
          description: "Available certification types",
          fields: [
            "offeringId", "name", "description", "validityPeriod", "requirements",
            "category", "createdAt", "createdBy", "companyId"
          ]
        },
        "/api/powerbi/activity-logs": {
          description: "Audit trail data (last 6 months default)",
          queryParameters: ["startDate", "endDate"],
          fields: [
            "logId", "userId", "employeeNumber", "action", "resourceType",
            "resourceId", "details", "ipAddress", "timestamp", "companyId"
          ]
        }
      };

      res.json({
        success: true,
        data: {
          version: "1.0",
          generatedAt: new Date().toISOString(),
          authentication: "Session-based authentication required",
          baseUrl: "/api/powerbi",
          endpoints: endpoints,
          notes: [
            "Company admin users see only their company's data",
            "Master admin users can filter by companyId or see all data",
            "All timestamps are in ISO format",
            "Activity logs are limited to 6 months by default for performance"
          ]
        }
      });
    } catch (error) {
      console.error("Power BI Metadata API error:", error);
      res.status(500).json({ 
        error: "Internal server error",
        message: "Failed to fetch metadata"
      });
    }
  });
}