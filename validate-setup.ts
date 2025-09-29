#!/usr/bin/env tsx

/**
 * Setup Validation Script
 * Run this to verify your certificate management system is properly configured
 */

import { db } from "./db";
import { companies } from "./db/schema";

async function validateSetup() {
  console.log("🔍 Certificate Management System - Setup Validation\n");

  const checks: string[] = [];
  let allPassed = true;

  // Check 1: Environment Variables
  console.log("1️⃣ Checking environment variables...");
  const requiredEnvVars = [
    'DATABASE_URL',
    'COMPANY_NAME', 
    'COMPANY_SLUG',
    'MAILERSEND_API_KEY',
    'FROM_EMAIL',
    'SESSION_SECRET'
  ];

  const missingVars = requiredEnvVars.filter(v => !process.env[v]);
  if (missingVars.length === 0) {
    console.log("   ✅ All required environment variables present");
    checks.push("✅ Environment variables");
  } else {
    console.log("   ❌ Missing environment variables:", missingVars);
    checks.push("❌ Environment variables");
    allPassed = false;
  }

  // Check 2: Database Connection
  console.log("\n2️⃣ Testing database connection...");
  try {
    await db.execute('SELECT NOW() as current_time');
    console.log("   ✅ Database connection successful");
    checks.push("✅ Database connection");
  } catch (error) {
    console.log("   ❌ Database connection failed:", error);
    checks.push("❌ Database connection");
    allPassed = false;
  }

  // Check 3: Company Record
  console.log("\n3️⃣ Checking company setup...");
  try {
    const company = await db.query.companies.findFirst();
    if (company) {
      console.log(`   ✅ Company found: ${company.name} (ID: ${company.id})`);
      checks.push("✅ Company record");
    } else {
      console.log("   ❌ No company record found - run setup first");
      checks.push("❌ Company record");
      allPassed = false;
    }
  } catch (error) {
    console.log("   ❌ Error checking company:", error);
    checks.push("❌ Company record");
    allPassed = false;
  }

  // Check 4: Theme Configuration
  console.log("\n4️⃣ Checking theme configuration...");
  try {
    const fs = await import('fs');
    if (fs.existsSync('./theme.json')) {
      const theme = JSON.parse(fs.readFileSync('./theme.json', 'utf-8'));
      console.log(`   ✅ Theme configured: ${theme.primary} (${theme.variant})`);
      checks.push("✅ Theme configuration");
    } else {
      console.log("   ⚠️ No theme.json found - using defaults");
      checks.push("⚠️ Theme configuration");
    }
  } catch (error) {
    console.log("   ❌ Error checking theme:", error);
    checks.push("❌ Theme configuration");
  }

  // Summary
  console.log("\n" + "=".repeat(50));
  console.log("📋 VALIDATION SUMMARY");
  console.log("=".repeat(50));
  
  checks.forEach(check => console.log(`   ${check}`));
  
  if (allPassed) {
    console.log("\n🎉 ALL CHECKS PASSED!");
    console.log("Your certificate management system is ready to use!");
    console.log("\n📋 Next Steps:");
    console.log("   • Start the application: npm run dev");
    console.log("   • Create your first admin user");
    console.log("   • Customize company settings");
    console.log("   • Deploy to production when ready");
  } else {
    console.log("\n⚠️ SOME CHECKS FAILED");
    console.log("Please fix the issues above before proceeding.");
    console.log("\n🔧 Common Solutions:");
    console.log("   • Add missing environment variables to Secrets");
    console.log("   • Ensure PostgreSQL database is added");
    console.log("   • Run: npm run quick-setup");
  }

  console.log(`\n🔗 Local URL: http://localhost:5000`);
  console.log(`📖 Need help? Check README.md or TEMPLATE-USAGE.md`);
}

validateSetup().catch((error) => {
  console.error("❌ Validation failed:", error);
  process.exit(1);
});