import { Request, Response, NextFunction } from "express";

export interface TenantScope {
  isMaster: boolean;
  companyId: number | null;
}

/**
 * Middleware to require authentication for LMS routes
 */
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.isAuthenticated() || !req.user) {
    return res.status(401).json({ error: "Authentication required" });
  }
  
  // Check if user is approved and active
  if (!req.user.approved || !req.user.active) {
    return res.status(403).json({ error: "Account not approved or inactive" });
  }
  
  next();
}

/**
 * Middleware to require specific roles for LMS routes
 */
export function requireRole(...roles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: "Authentication required" });
    }
    
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ 
        error: "Insufficient permissions",
        required: roles,
        current: req.user.role
      });
    }
    
    next();
  };
}

/**
 * Middleware to require admin roles (master_admin or company_admin)
 */
export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.user) {
    return res.status(401).json({ error: "Authentication required" });
  }
  
  const adminRoles = ["master_admin", "company_admin"];
  if (!adminRoles.includes(req.user.role)) {
    return res.status(403).json({ 
      error: "Admin access required",
      required: adminRoles,
      current: req.user.role
    });
  }
  
  next();
}

/**
 * Get tenant scope information for the current user
 */
export function getTenantScope(req: Request): TenantScope {
  if (!req.user) {
    throw new Error("User not authenticated");
  }
  
  const isMaster = req.user.role === "master_admin";
  const companyId = isMaster ? null : req.user.companyId || null;
  
  return { isMaster, companyId };
}

/**
 * Middleware to add tenant scope to request object
 */
export function addTenantScope(req: Request & { tenantScope?: TenantScope }, res: Response, next: NextFunction) {
  try {
    req.tenantScope = getTenantScope(req);
    next();
  } catch (error) {
    return res.status(401).json({ error: "Unable to determine tenant scope" });
  }
}

/**
 * Validate that a company ID is accessible by the current user
 */
export function validateCompanyAccess(req: Request, companyId: number): boolean {
  if (!req.user) {
    return false;
  }
  
  const { isMaster } = getTenantScope(req);
  
  // Master admins can access any company
  if (isMaster) {
    return true;
  }
  
  // Other users can only access their own company
  return req.user.companyId === companyId;
}

/**
 * Middleware to validate company access for a route parameter
 */
export function requireCompanyAccess(paramName = "companyId") {
  return (req: Request, res: Response, next: NextFunction) => {
    const companyId = parseInt(req.params[paramName] || req.body[paramName] || req.query[paramName] as string);
    
    if (isNaN(companyId)) {
      return res.status(400).json({ error: "Invalid company ID" });
    }
    
    if (!validateCompanyAccess(req, companyId)) {
      return res.status(403).json({ error: "Access denied to this company" });
    }
    
    next();
  };
}