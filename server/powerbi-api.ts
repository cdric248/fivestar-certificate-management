import type { Express } from "express";
import { eq, and, or, sql, count, desc, asc, isNull, gte, lte } from "drizzle-orm";
import { 
  users, 
  companies, 
  certificates, 
  certificationOfferings, 
  activityLogs,
  companyNotificationSettings
} from "@db/schema";
import { db } from "@db";
import bcrypt from "bcryptjs";

// Enhanced Power BI API with Basic Authentication support
export function setupPowerBIAPI(app: Express) {
  
  // Simple test endpoint without authentication - use different path to avoid Vite interception
  app.get("/powerbi-api/ping", (req, res) => {
    console.log('>>> Power BI Ping - Request received from:', req.ip);
    console.log('>>> Power BI Ping - This endpoint is working!');
    res.json({
      success: true,
      message: "Power BI API is running",
      timestamp: new Date().toISOString()
    });
  });

  // Debug endpoint to test basic connectivity
  app.get("/powerbi-api/debug", (req, res) => {
    console.log('Power BI Debug - Request received');
    console.log('Headers:', req.headers);
    res.setHeader('Content-Type', 'text/html');
    res.send(`
      <html>
        <body>
          <h1>Power BI API Debug</h1>
          <p>API is working! Time: ${new Date().toISOString()}</p>
          <button onclick="testPing()">Test Ping</button>
          <button onclick="testAuth()">Test Auth</button>
          <div id="results"></div>
          <script>
            async function testPing() {
              const response = await fetch('/powerbi-api/ping');
              const data = await response.json();
              document.getElementById('results').innerHTML = '<h3>Ping:</h3><pre>' + JSON.stringify(data, null, 2) + '</pre>';
            }
            async function testAuth() {
              const credentials = btoa('Test2:Test2023');
              const response = await fetch('/powerbi-api/test-auth', {
                headers: { 'Authorization': 'Basic ' + credentials }
              });
              const data = await response.json();
              document.getElementById('results').innerHTML = '<h3>Auth:</h3><pre>' + JSON.stringify(data, null, 2) + '</pre>';
            }
          </script>
        </body>
      </html>
    `);
  });
  
  // Enhanced authentication middleware supporting both session and basic auth
  const requireAuth = async (req: any, res: any, next: any) => {
    // Try session authentication first
    if (req.isAuthenticated && req.isAuthenticated()) {
      return next();
    }

    // Try basic authentication for Power BI
    const authHeader = req.headers.authorization;
    console.log('Power BI Auth - Authorization header:', authHeader ? 'Present' : 'Missing');
    
    if (authHeader && authHeader.startsWith('Basic ')) {
      try {
        const base64Credentials = authHeader.split(' ')[1];
        const credentials = Buffer.from(base64Credentials, 'base64').toString('ascii');
        const [employeeNumber, password] = credentials.split(':');
        
        console.log('Power BI Auth - Employee Number:', employeeNumber);
        console.log('Power BI Auth - Password provided:', password ? 'Yes' : 'No');

        if (!employeeNumber || !password) {
          console.log('Power BI Auth - Missing credentials');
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

        console.log('Power BI Auth - User found:', user ? 'Yes' : 'No');
        if (user) {
          console.log('Power BI Auth - User active:', user.active);
          console.log('Power BI Auth - User approved:', user.approved);
        }

        if (!user || !user.active || !user.approved) {
          console.log('Power BI Auth - User validation failed');
          return res.status(401).json({ 
            error: "Invalid credentials or inactive account" 
          });
        }

        // Verify password
        if (!user.password) {
          console.log('Power BI Auth - No password hash in database');
          return res.status(401).json({ 
            error: "Invalid credentials" 
          });
        }
        
        console.log('Power BI Auth - Comparing password...');
        const isValidPassword = await bcrypt.compare(password, user.password);
        console.log('Power BI Auth - Password valid:', isValidPassword);
        
        if (!isValidPassword) {
          console.log('Power BI Auth - Password comparison failed');
          return res.status(401).json({ 
            error: "Invalid credentials" 
          });
        }

        console.log('Power BI Auth - Authentication successful for:', employeeNumber);
        // Attach user to request for authorization
        (req as any).user = user;
        return next();

      } catch (error) {
        console.error('Power BI Auth - Basic auth error:', error);
        return res.status(401).json({ 
          error: "Authentication failed" 
        });
      }
    }

    return res.status(401).json({ 
      error: "Authentication required. Use Basic auth with employee number and password." 
    });
  };

  // 0. Test endpoint for authentication debugging
  app.get("/powerbi-api/test-auth", (req, res, next) => {
    console.log('Power BI Test Auth - Request received');
    console.log('Power BI Test Auth - Headers:', req.headers);
    requireAuth(req, res, next);
  }, async (req: any, res: any) => {
    try {
      const user = req.user;
      if (!user) {
        return res.status(401).json({ error: "User not authenticated" });
      }
      
      res.json({
        success: true,
        message: "Authentication successful",
        user: {
          employeeNumber: user.employeeNumber,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role,
          companyId: user.companyId
        }
      });
    } catch (error) {
      console.error("Power BI Test Auth error:", error);
      res.status(500).json({ 
        error: "Internal server error",
        message: "Failed to test authentication"
      });
    }
  });

  // 1. Companies Overview
  app.get("/powerbi-api/companies", requireAuth, async (req, res) => {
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
  app.get("/powerbi-api/employees", requireAuth, async (req, res) => {
    try {
      const user = req.user;
      if (!user) {
        return res.status(401).json({ error: "User not authenticated" });
      }

      let employeesData;

      // Apply company filter for non-master admins
      if (user.role !== "master_admin" && user.companyId) {
        employeesData = await db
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
          .where(eq(users.companyId, user.companyId));
      } else if (req.query.companyId) {
        employeesData = await db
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
          .where(eq(users.companyId, parseInt(req.query.companyId as string)));
      } else {
        employeesData = await db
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
          .from(users);
      }
      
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
  app.get("/powerbi-api/certificates", requireAuth, async (req, res) => {
    try {
      const user = req.user;
      if (!user) {
        return res.status(401).json({ error: "User not authenticated" });
      }

      let certificatesData;

      // Apply company filter for non-master admins
      if (user.role !== "master_admin" && user.companyId) {
        certificatesData = await db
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
            employeeFirstName: users.firstName,
            employeeLastName: users.lastName,
            employeeNumber: users.employeeNumber,
            employeeEmail: users.email,
            companyId: users.companyId,
            offeringName: certificationOfferings.name,
            offeringCategory: certificationOfferings.category
          })
          .from(certificates)
          .leftJoin(users, eq(certificates.userId, users.id))
          .leftJoin(certificationOfferings, eq(certificates.offeringId, certificationOfferings.id))
          .where(eq(users.companyId, user.companyId));
      } else if (req.query.companyId) {
        certificatesData = await db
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
            employeeFirstName: users.firstName,
            employeeLastName: users.lastName,
            employeeNumber: users.employeeNumber,
            employeeEmail: users.email,
            companyId: users.companyId,
            offeringName: certificationOfferings.name,
            offeringCategory: certificationOfferings.category
          })
          .from(certificates)
          .leftJoin(users, eq(certificates.userId, users.id))
          .leftJoin(certificationOfferings, eq(certificates.offeringId, certificationOfferings.id))
          .where(eq(users.companyId, parseInt(req.query.companyId as string)));
      } else {
        certificatesData = await db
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
            employeeFirstName: users.firstName,
            employeeLastName: users.lastName,
            employeeNumber: users.employeeNumber,
            employeeEmail: users.email,
            companyId: users.companyId,
            offeringName: certificationOfferings.name,
            offeringCategory: certificationOfferings.category
          })
          .from(certificates)
          .leftJoin(users, eq(certificates.userId, users.id))
          .leftJoin(certificationOfferings, eq(certificates.offeringId, certificationOfferings.id));
      }

      res.json({
        success: true,
        data: certificatesData,
        metadata: {
          endpoint: "certificates",
          generatedAt: new Date().toISOString(),
          recordCount: certificatesData.length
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

  // 4. Certification Offerings Data
  app.get("/powerbi-api/certification-offerings", requireAuth, async (req, res) => {
    try {
      const user = req.user;
      if (!user) {
        return res.status(401).json({ error: "User not authenticated" });
      }

      let offeringsData;

      // Apply company filter for non-master admins
      if (user.role !== "master_admin" && user.companyId) {
        offeringsData = await db
          .select({
            offeringId: certificationOfferings.id,
            name: certificationOfferings.name,
            description: certificationOfferings.description,
            validityPeriod: certificationOfferings.validityPeriod,
            requirements: certificationOfferings.requirements,
            category: certificationOfferings.category,
            createdAt: certificationOfferings.createdAt,
            companyId: certificationOfferings.companyId
          })
          .from(certificationOfferings)
          .where(or(
            eq(certificationOfferings.companyId, user.companyId),
            isNull(certificationOfferings.companyId)
          ));
      } else {
        offeringsData = await db
          .select({
            offeringId: certificationOfferings.id,
            name: certificationOfferings.name,
            description: certificationOfferings.description,
            validityPeriod: certificationOfferings.validityPeriod,
            requirements: certificationOfferings.requirements,
            category: certificationOfferings.category,
            createdAt: certificationOfferings.createdAt,
            companyId: certificationOfferings.companyId
          })
          .from(certificationOfferings);
      }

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

  // 5. Activity Logs Data
  app.get("/powerbi-api/activity-logs", requireAuth, async (req, res) => {
    try {
      const user = req.user;
      if (!user) {
        return res.status(401).json({ error: "User not authenticated" });
      }

      // Date filtering
      const startDate = req.query.startDate ? new Date(req.query.startDate as string) : new Date(Date.now() - 6 * 30 * 24 * 60 * 60 * 1000);
      const endDate = req.query.endDate ? new Date(req.query.endDate as string) : new Date();

      let logsData;

      // Apply company filter for non-master admins
      if (user.role !== "master_admin" && user.companyId) {
        if (req.query.startDate || req.query.endDate) {
          // With date filtering
          logsData = await db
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
            .where(and(
              eq(activityLogs.companyId, user.companyId),
              sql`${activityLogs.timestamp} >= ${startDate.toISOString()}::timestamp`,
              sql`${activityLogs.timestamp} <= ${endDate.toISOString()}::timestamp`
            ))
            .orderBy(desc(activityLogs.timestamp))
            .limit(10000);
        } else {
          // Without date filtering (last 6 months default)
          logsData = await db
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
            .where(and(
              eq(activityLogs.companyId, user.companyId),
              sql`${activityLogs.timestamp} >= ${startDate.toISOString()}::timestamp`
            ))
            .orderBy(desc(activityLogs.timestamp))
            .limit(10000);
        }
      } else {
        if (req.query.startDate || req.query.endDate) {
          // With date filtering
          logsData = await db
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
            .where(and(
              sql`${activityLogs.timestamp} >= ${startDate.toISOString()}::timestamp`,
              sql`${activityLogs.timestamp} <= ${endDate.toISOString()}::timestamp`
            ))
            .orderBy(desc(activityLogs.timestamp))
            .limit(10000);
        } else {
          // Without date filtering (last 6 months default)
          logsData = await db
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
            .where(sql`${activityLogs.timestamp} >= ${startDate.toISOString()}::timestamp`)
            .orderBy(desc(activityLogs.timestamp))
            .limit(10000);
        }
      }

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
  app.get("/powerbi-api/metadata", requireAuth, async (req, res) => {
    try {
      const endpoints = {
        "/powerbi-api/companies": {
          description: "Company overview with employee and certificate statistics",
          fields: [
            "companyId", "companyName", "address", "phone", "createdAt",
            "employeeCount", "certificateCount", "activeCertificateCount"
          ]
        },
        "/powerbi-api/employees": {
          description: "Employee information",
          queryParameters: ["companyId (for master admin)"],
          fields: [
            "employeeId", "firstName", "lastName", "employeeNumber", "email",
            "jobTitle", "role", "active", "approved", "createdAt", "companyId"
          ]
        },
        "/powerbi-api/certificates": {
          description: "Certificate data with expiry calculations",
          queryParameters: ["companyId (for master admin)"],
          fields: [
            "certificateId", "userId", "offeringId", "status", "issuedDate",
            "expiryDate", "description", "isExternal", "issuingOrganization",
            "employeeFirstName", "employeeLastName", "employeeNumber",
            "offeringName", "offeringCategory"
          ]
        },
        "/powerbi-api/certification-offerings": {
          description: "Available certification types",
          fields: [
            "offeringId", "name", "description", "validityPeriod", "requirements",
            "category", "createdAt", "companyId"
          ]
        },
        "/powerbi-api/activity-logs": {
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
          authentication: "Basic authentication with employee number and password",
          baseUrl: "/api/powerbi",
          endpoints: endpoints,
          notes: [
            "Company admin users see only their company's data",
            "Master admin users can filter by companyId or see all data",
            "All timestamps are in ISO format",
            "Activity logs are limited to 6 months by default for performance",
            "Use Basic auth with employee number as username and account password"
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