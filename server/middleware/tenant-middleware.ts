import { Request, Response, NextFunction } from "express";
import { getDatabaseByCompanyId } from "../services/tenant";
import { db } from "db";

// Extend Express Request interface to include database instance
declare global {
  namespace Express {
    interface Request {
      database?: any;
      tenantCompanyId?: number;
    }
  }
}

/**
 * Middleware to attach the appropriate database instance to the request
 * based on the user's company context
 */
export async function tenantDatabaseMiddleware(req: Request, res: Response, next: NextFunction) {
  try {
    // Default to main database
    req.database = db;
    req.tenantCompanyId = undefined;

    // Skip database routing for non-API routes
    if (!req.path.startsWith('/api/')) {
      return next();
    }

    // Skip database routing for auth routes and public endpoints
    const publicRoutes = ['/api/login', '/api/register', '/api/logout', '/api/me'];
    if (publicRoutes.some(route => req.path.startsWith(route))) {
      return next();
    }

    // Get user from session (assuming auth middleware has already run)
    const user = req.user as any;
    
    if (!user || !user.companyId) {
      // No user or company context, use main database
      return next();
    }

    // Store company ID for reference
    req.tenantCompanyId = user.companyId;

    // Get the appropriate database for this company
    try {
      const database = await getDatabaseByCompanyId(user.companyId);
      req.database = database;
    } catch (dbError) {
      console.error(`Failed to get tenant database for company ${user.companyId}:`, dbError);
      // Don't fallback to shared DB - this could leak data between tenants
      // Instead, return an error for tenant-specific operations
      req.database = null;
    }

    next();
  } catch (error) {
    console.error("Error in tenant database middleware:", error);
    // On middleware error, use main database (for backward compatibility)
    req.database = db;
    next();
  }
}

/**
 * Middleware specifically for admin routes that need to access main database
 * regardless of tenant context (for managing tenants, system settings, etc.)
 */
export function mainDatabaseMiddleware(req: Request, res: Response, next: NextFunction) {
  req.database = db;
  req.tenantCompanyId = undefined;
  next();
}

/**
 * Middleware to ensure tenant has migrated to separate database
 * Blocks requests if tenant is in migration state or should be using separate DB
 */
export async function requireTenantMigration(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user as any;
    
    if (!user || !user.companyId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    // Import here to avoid circular dependencies
    const { getTenantByCompanyId } = await import("../services/tenant");
    const tenant = await getTenantByCompanyId(user.companyId);
    
    if (tenant && tenant.status === "migrating") {
      return res.status(503).json({ 
        error: "System maintenance in progress. Please try again later.",
        code: "TENANT_MIGRATING"
      });
    }

    next();
  } catch (error) {
    console.error("Error checking tenant migration status:", error);
    next(); // Continue on error
  }
}

/**
 * Helper function to get database from request with fallback
 * Throws error if tenant database lookup failed (null) to prevent data leakage
 */
export function getRequestDatabase(req: Request) {
  if (req.database === null) {
    throw new Error("Tenant database unavailable - operation cannot proceed");
  }
  return req.database || db;
}

/**
 * Helper function to check if request is using tenant database
 */
export function isUsingTenantDatabase(req: Request): boolean {
  return req.database !== db && req.tenantCompanyId !== undefined;
}