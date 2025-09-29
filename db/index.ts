import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "@db/schema";

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

// Connection configuration
const connectionConfig = {
  max: 20,
  idle_timeout: 30,
  connect_timeout: 10,
};

// Create main PostgreSQL client (for shared/system data)
const mainClient = postgres(process.env.DATABASE_URL, connectionConfig);

// Create main Drizzle ORM instance (for shared/system data)
export const db = drizzle(mainClient, { schema });

// Interface for cached connection
interface CachedConnection {
  drizzle: ReturnType<typeof drizzle>;
  client: postgres.Sql;
}

// Cache for tenant database connections with postgres clients
const tenantConnections = new Map<string, CachedConnection>();

/**
 * Create a database connection with shared schema
 * Used by tenant service and migration scripts
 */
export function createDatabaseConnection(databaseUrl: string, cacheKey?: string) {
  // Check cache first if cache key provided
  if (cacheKey && tenantConnections.has(cacheKey)) {
    const cached = tenantConnections.get(cacheKey)!;
    return cached.drizzle;
  }

  // Create new connection
  const client = postgres(databaseUrl, connectionConfig);
  const dbInstance = drizzle(client, { schema });

  // Cache both drizzle instance and postgres client if cache key provided
  if (cacheKey) {
    tenantConnections.set(cacheKey, {
      drizzle: dbInstance,
      client: client
    });
  }

  return dbInstance;
}

/**
 * Clear cached tenant connections and properly close postgres clients
 */
export function clearTenantConnections() {
  // Close all postgres clients before clearing cache
  const entries = Array.from(tenantConnections.entries());
  for (const [key, connection] of entries) {
    try {
      connection.client.end();
    } catch (error) {
      console.warn(`Failed to close postgres client for ${key}:`, error);
    }
  }
  tenantConnections.clear();
}

/**
 * Close a specific tenant connection
 */
export function closeTenantConnection(cacheKey: string) {
  const connection = tenantConnections.get(cacheKey);
  if (connection) {
    try {
      connection.client.end();
    } catch (error) {
      console.warn(`Failed to close postgres client for ${cacheKey}:`, error);
    }
    tenantConnections.delete(cacheKey);
  }
}

// Export schema for external use
export { schema };
