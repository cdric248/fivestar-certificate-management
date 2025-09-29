import { db, createDatabaseConnection, closeTenantConnection as dbCloseTenantConnection, clearTenantConnections } from "db";
import { tenants, companies } from "@db/schema";
import { eq } from "drizzle-orm";

// Interface for tenant information
export interface TenantInfo {
  id: number;
  companyId: number;
  slug: string;
  databaseUrl: string;
  status: "active" | "migrating" | "inactive";
  migratedAt?: Date | null;
}

// Get tenant information by company ID
export async function getTenantByCompanyId(companyId: number): Promise<TenantInfo | null> {
  try {
    const tenant = await db.query.tenants.findFirst({
      where: eq(tenants.companyId, companyId),
    });
    return tenant as TenantInfo | null;
  } catch (error) {
    console.error("Error fetching tenant by company ID:", error);
    return null;
  }
}

// Get tenant information by slug
export async function getTenantBySlug(slug: string): Promise<TenantInfo | null> {
  try {
    const tenant = await db.query.tenants.findFirst({
      where: eq(tenants.slug, slug),
    });
    return tenant as TenantInfo | null;
  } catch (error) {
    console.error("Error fetching tenant by slug:", error);
    return null;
  }
}

// Get or create database connection for tenant
export async function getTenantDatabase(tenantInfo: TenantInfo) {
  // Return main database if tenant is not migrated yet
  if (tenantInfo.status !== "active") {
    return db;
  }

  const cacheKey = `tenant-${tenantInfo.slug}`;
  
  // Use shared database connection infrastructure
  return createDatabaseConnection(tenantInfo.databaseUrl, cacheKey);
}

// Get database connection by company ID (main routing function)
export async function getDatabaseByCompanyId(companyId: number) {
  const tenant = await getTenantByCompanyId(companyId);
  
  if (!tenant) {
    // Company doesn't have a separate database, use main database
    return db;
  }
  
  return getTenantDatabase(tenant);
}

// Create tenant entry for a company
export async function createTenant(companyId: number, slug: string, databaseUrl: string) {
  try {
    const [newTenant] = await db.insert(tenants).values({
      companyId,
      slug,
      databaseUrl,
      status: "inactive",
    }).returning();
    
    return newTenant;
  } catch (error) {
    console.error("Error creating tenant:", error);
    throw error;
  }
}

// Update tenant status
export async function updateTenantStatus(companyId: number, status: "active" | "migrating" | "inactive", migratedAt?: Date) {
  try {
    const [updatedTenant] = await db.update(tenants)
      .set({ 
        status, 
        migratedAt,
        updatedAt: new Date()
      })
      .where(eq(tenants.companyId, companyId))
      .returning();
    
    // Clear cache when status changes
    const tenant = await getTenantByCompanyId(companyId);
    if (tenant) {
      const cacheKey = `tenant-${tenant.slug}`;
      dbCloseTenantConnection(cacheKey);
    }
    
    return updatedTenant;
  } catch (error) {
    console.error("Error updating tenant status:", error);
    throw error;
  }
}

// List all tenants
export async function getAllTenants() {
  try {
    return await db.query.tenants.findMany({
      with: {
        company: true,
      },
    });
  } catch (error) {
    console.error("Error fetching all tenants:", error);
    return [];
  }
}

// Close tenant database connection
export function closeTenantConnection(slug: string) {
  const cacheKey = `tenant-${slug}`;
  dbCloseTenantConnection(cacheKey);
}

// Close all tenant connections (useful for graceful shutdown)
export function closeAllTenantConnections() {
  // Use the db module's clearTenantConnections function
  clearTenantConnections();
}