import { db } from "@db";
import { activityLogs, users, type InsertActivityLog } from "@db/schema";
import { Request } from "express";
import { eq } from "drizzle-orm";

interface LogActivityParams {
  userId?: number;
  employeeNumber?: string;
  action: string;
  resourceType?: string;
  resourceId?: number;
  details?: any;
  req?: Request;
  companyId?: number;
}

export async function logActivity(params: LogActivityParams) {
  try {
    const {
      userId,
      employeeNumber,
      action,
      resourceType,
      resourceId,
      details,
      req,
      companyId
    } = params;

    const activityData: InsertActivityLog = {
      userId,
      employeeNumber,
      action,
      resourceType,
      resourceId,
      details: details ? JSON.stringify(details) : null,
      ipAddress: req ? getClientIP(req) : null,
      userAgent: req?.get('User-Agent') || null,
      companyId,
      sessionId: req?.sessionID || null,
      timestamp: new Date(),
    };

    await db.insert(activityLogs).values(activityData);
  } catch (error) {
    console.error('Failed to log activity:', error);
    // Don't throw error to avoid disrupting main application flow
  }
}

export async function logLogin(employeeNumber: string, success: boolean, req: Request, errorMessage?: string) {
  // Get user's company ID if login was successful
  let companyId: number | undefined;
  if (success) {
    try {
      const user = await db.query.users.findFirst({
        where: eq(users.employeeNumber, employeeNumber)
      });
      companyId = user?.companyId || undefined;
    } catch (error) {
      console.error('Error getting user company for activity log:', error);
    }
  }

  await logActivity({
    employeeNumber,
    action: success ? 'login_success' : 'login_failed',
    details: {
      success,
      errorMessage,
      timestamp: new Date().toISOString()
    },
    req,
    companyId
  });
}

export async function logLogout(userId: number, employeeNumber: string, req: Request) {
  await logActivity({
    userId,
    employeeNumber,
    action: 'logout',
    req
  });
}

export async function logDataChange(
  userId: number,
  action: 'create' | 'update' | 'delete',
  resourceType: string,
  resourceId: number,
  details: any,
  req: Request,
  companyId?: number
) {
  console.log(`Logging data change: ${action} ${resourceType} ${resourceId} by user ${userId}`);
  await logActivity({
    userId,
    action,
    resourceType,
    resourceId,
    details,
    req,
    companyId
  });
}

export async function logBulkImport(
  userId: number,
  resourceType: string,
  recordCount: number,
  successCount: number,
  errorCount: number,
  req: Request,
  companyId?: number
) {
  await logActivity({
    userId,
    action: 'bulk_import',
    resourceType,
    details: {
      totalRecords: recordCount,
      successfulRecords: successCount,
      failedRecords: errorCount,
      timestamp: new Date().toISOString()
    },
    req,
    companyId
  });
}

export async function logExport(
  userId: number,
  resourceType: string,
  exportType: string,
  recordCount: number,
  req: Request,
  companyId?: number
) {
  await logActivity({
    userId,
    action: 'export',
    resourceType,
    details: {
      exportType,
      recordCount,
      timestamp: new Date().toISOString()
    },
    req,
    companyId
  });
}

export async function logPageView(
  userId: number,
  page: string,
  req: Request,
  companyId?: number
) {
  await logActivity({
    userId,
    action: 'page_view',
    resourceType: 'page',
    details: {
      page,
      timestamp: new Date().toISOString()
    },
    req,
    companyId
  });
}

export async function logPasswordReset(
  targetUserId: number,
  adminUserId: number,
  req: Request,
  companyId?: number
) {
  await logActivity({
    userId: adminUserId,
    action: 'password_reset',
    resourceType: 'user',
    resourceId: targetUserId,
    details: {
      targetUserId,
      timestamp: new Date().toISOString()
    },
    req,
    companyId
  });
}

function getClientIP(req: Request): string {
  return (
    (req.headers['x-forwarded-for'] as string)?.split(',')[0] ||
    req.connection.remoteAddress ||
    req.socket.remoteAddress ||
    'unknown'
  );
}