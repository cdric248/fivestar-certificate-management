import passport from "passport";
import { Strategy as LocalStrategy } from "passport-local";
import { type Express } from "express";
import session from "express-session";
import createMemoryStore from "memorystore";
import { scrypt, randomBytes, timingSafeEqual } from "crypto";
import { promisify } from "util";
import { users } from "@db/schema";
import { db } from "@db";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { logLogin, logLogout } from "./services/activity-logger";

declare global {
  namespace Express {
    interface User {
      id: number;
      firstName: string | null;
      lastName: string | null;
      employeeNumber: string;
      role: "master_admin" | "company_admin" | "company_view_only" | "employee";
      companyId?: number | null;
      email: string | null;
      approved: boolean;
      active: boolean;
      mustChangePassword: boolean;
    }
  }
}

const scryptAsync = promisify(scrypt);

// Simple password hashing
export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex');
  const buf = await scryptAsync(password, salt, 64) as Buffer;
  return `${buf.toString('hex')}.${salt}`;
}

// Password verification that supports both bcrypt and our custom format
export async function verifyPassword(supplied: string, stored: string) {
  // Check if this is a bcrypt hash (starts with $2b$)
  if (stored.startsWith('$2b$')) {
    return bcrypt.compare(supplied, stored);
  }
  
  // Otherwise use our custom hash format
  const [hashedPassword, salt] = stored.split('.');
  if (!hashedPassword || !salt) return false;

  const hashedBuf = Buffer.from(hashedPassword, 'hex');
  const suppliedBuf = await scryptAsync(supplied, salt, 64) as Buffer;
  return timingSafeEqual(hashedBuf, suppliedBuf);
}

export function setupAuth(app: Express) {
  // Simple in-memory session store with proper configuration
  const MemoryStore = createMemoryStore(session);
  const sessionStore = new MemoryStore({
    checkPeriod: 86400000 // Prune expired entries every 24h
  });

  // Set trust proxy for secure cookies behind reverse proxy
  app.set('trust proxy', 1);

  // Configure session middleware with appropriate settings for development
  app.use(session({
    secret: process.env.SESSION_SECRET || 'development-secret-key',
    name: 'sessionId', // Custom cookie name
    resave: false,
    saveUninitialized: true, // Changed to true to ensure session IDs are assigned
    store: sessionStore,
    cookie: {
      secure: false, // Set to false for development
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 24 * 60 * 60 * 1000, // 24 hours
      path: '/'
    }
  }));
  
  // Debug session configurations
  console.log('Session configured:', {
    cookieSecure: false,
    cookieSameSite: 'lax',
    cookieMaxAge: 24 * 60 * 60 * 1000,
    trustProxy: app.get('trust proxy')
  });

  app.use(passport.initialize());
  app.use(passport.session());

  // Configure LocalStrategy with proper error handling
  passport.use(new LocalStrategy(async (username, password, done) => {
    try {
      console.log('Attempting login for employeeNumber:', username);
      
      // Use drizzle ORM for better type safety
      const user = await db.query.users.findFirst({
        where: eq(users.employeeNumber, username)
      });

      if (!user || !user.active) {
        console.log('Login failed: User not found or inactive');
        return done(null, false);
      }

      if (!user.password) {
        console.log('Login failed: User has no password set');
        return done(null, false);
      }

      const isValid = await verifyPassword(password, user.password as string);
      if (!isValid) {
        console.log('Login failed: Invalid password');
        return done(null, false);
      }

      console.log('Login successful for employeeNumber:', username);
      return done(null, {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        employeeNumber: user.employeeNumber,
        role: user.role,
        companyId: user.companyId,
        email: user.email,
        approved: user.approved,
        active: user.active,
        mustChangePassword: user.mustChangePassword
      });
    } catch (err) {
      console.error('Login error:', err);
      return done(err);
    }
  }));

  // Serialize/deserialize with proper error handling
  passport.serializeUser((user, done) => {
    console.log('Serializing user:', user.id);
    done(null, user.id);
  });

  passport.deserializeUser(async (id: number, done) => {
    try {
      console.log('Deserializing user:', id);
      
      // Use drizzle ORM for better type safety
      const user = await db.query.users.findFirst({
        where: eq(users.id, id)
      });

      if (!user) {
        console.log('Deserialization failed: User not found');
        return done(null, false);
      }

      console.log('Deserialization successful for user:', user.employeeNumber);
      done(null, {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        employeeNumber: user.employeeNumber,
        role: user.role,
        companyId: user.companyId,
        email: user.email,
        approved: user.approved,
        active: user.active,
        mustChangePassword: user.mustChangePassword
      });
    } catch (err) {
      console.error('Deserialization error:', err);
      done(err);
    }
  });

  // Auth routes with proper error handling and logging
  app.post("/api/login", (req, res, next) => {
    console.log('Login attempt for:', req.body.username);

    passport.authenticate("local", async (err: any, user: Express.User | false, info: { message: string }) => {
      if (err) {
        console.error('Authentication error:', err);
        await logLogin(req.body.username, false, req, "Authentication error");
        return next(err);
      }
      if (!user) {
        console.log('Authentication failed:', info);
        await logLogin(req.body.username, false, req, "Invalid credentials");
        return res.status(401).json({ message: "Invalid credentials" });
      }

      req.logIn(user, async (err: any) => {
        if (err) {
          console.error('Login error:', err);
          await logLogin(req.body.username, false, req, "Login error");
          return next(err);
        }
        console.log('Login successful for:', user.employeeNumber);
        await logLogin(user.employeeNumber, true, req);
        res.json({ user });
      });
    })(req, res, next);
  });

  app.post("/api/logout", async (req, res) => {
    const userId = req.user?.id;
    const employeeNumber = req.user?.employeeNumber;
    console.log('Logout request for user:', employeeNumber);

    req.logout(async (err: any) => {
      if (err) {
        console.error('Logout error:', err);
        return res.status(500).json({ message: "Logout failed" });
      }
      
      if (userId && employeeNumber) {
        await logLogout(userId, employeeNumber, req);
      }
      
      console.log('Logout successful for:', employeeNumber);
      req.session.destroy((err: any) => {
        if (err) {
          console.error('Session destruction error:', err);
        }
        res.json({ message: "Logged out" });
      });
    });
  });

  // Change endpoint to match client's expectation
  app.get("/api/me", (req, res) => {
    console.log('Session ID:', req.sessionID);
    console.log('Is Authenticated:', req.isAuthenticated());
    console.log('User:', req.user);
    console.log('Session:', req.session);
    console.log('Cookies:', req.headers.cookie);

    if (!req.isAuthenticated()) {
      // Add additional debugging info in dev mode
      return res.status(401).json({ 
        message: "Not authenticated",
        // Only include this debug info in development
        debug: {
          sessionExists: !!req.session,
          sessionId: req.sessionID,
          hasUser: !!req.user
        }
      });
    }
    
    console.log('Authentication successful, returning user data');
    res.json(req.user);
  });
  
  // Keep old endpoint for backward compatibility
  app.get("/api/user", (req, res) => {
    if (!req.isAuthenticated()) {
      return res.status(401).json({ message: "Not authenticated" });
    }
    res.json(req.user);
  });
}