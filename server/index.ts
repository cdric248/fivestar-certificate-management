import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes";
import { setupVite, serveStatic, log } from "./vite";
import { setupAuth } from "./auth";
import { startScheduler } from "./services/scheduler";
import { tenantDatabaseMiddleware, requireTenantMigration } from "./middleware/tenant-middleware";

const app = express();

// Set trust proxy for secure cookies behind reverse proxy
app.set("trust proxy", 1);

// Basic middleware
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// Serve static files from uploads directory
app.use('/uploads', express.static('uploads'));
app.use('/tmp_signature', express.static('tmp_signature'));

// Add CORS configuration before auth setup
app.use((req, res, next) => {
  // Allow credentials and set other CORS headers
  res.header('Access-Control-Allow-Origin', req.headers.origin || '');
  res.header('Access-Control-Allow-Credentials', 'true');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');

  // Handle preflight requests
  if (req.method === 'OPTIONS') {
    res.sendStatus(200);
  } else {
    next();
  }
});

// Setup authentication before routes
setupAuth(app);

// Setup tenant database routing middleware after auth
app.use(tenantDatabaseMiddleware);
// Note: requireTenantMigration will be applied selectively in routes, not globally

// Register Power BI API routes early to prevent frontend interception
import { setupPowerBIAPI } from "./powerbi-api";

// Power BI API interceptor - handle before any other middleware
app.use('/api/powerbi', (req, res, next) => {
  console.log('>>> Power BI API request intercepted:', req.method, req.path);
  // Let the request continue to be handled by Power BI routes
  next();
});

console.log('>>> Setting up Power BI API before frontend routes...');
setupPowerBIAPI(app);
console.log('>>> Power BI API setup complete');

// Mount LMS API early to avoid frontend interception
import lmsRouter from "./lms/router";
console.log('>>> Setting up LMS API...');
app.use("/api/lms", lmsRouter);
console.log('>>> LMS API setup complete');

// Logging middleware with proper error handling
app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  // Capture JSON responses for logging
  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  // Log requests and responses
  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }

      if (logLine.length > 80) {
        logLine = logLine.slice(0, 79) + "…";
      }

      log(logLine);
    }
  });

  next();
});

(async () => {
  const server = registerRoutes(app);

  // Global error handler
  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Global error handler:', err);
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";

    res.status(status).json({ 
      message,
      error: process.env.NODE_ENV === 'development' ? err.toString() : undefined 
    });
  });

  // Setup Vite or static serving based on environment
  if (app.get("env") === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const PORT = process.env.PORT || 5000;
  server.listen(PORT, () => {
    log(`serving on port ${PORT}`);
    
    // Start the certificate expiration notification scheduler
    startScheduler();
  });
})();