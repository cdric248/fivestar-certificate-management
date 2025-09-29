#!/usr/bin/env tsx

/**
 * Quick Setup for Certificate Management System
 * This script automates the initial setup for any client
 */

import { execSync } from "child_process";
import { db } from "./db";
import { companies } from "./db/schema";
import * as fs from "fs";

async function quickSetup() {
  console.log("🚀 Certificate Management System - Quick Setup\n");

  try {
    // Step 1: Check environment variables
    console.log("🔍 Checking configuration...");
    const requiredVars = ['DATABASE_URL', 'COMPANY_NAME', 'COMPANY_SLUG'];
    const missing = requiredVars.filter(v => !process.env[v]);
    
    if (missing.length > 0) {
      console.error("❌ Missing required environment variables:");
      missing.forEach(v => console.error(`   - ${v}`));
      console.log("\n📝 Please add these to your Replit Secrets first");
      process.exit(1);
    }

    // Step 2: Install dependencies
    console.log("📦 Installing dependencies...");
    execSync("npm install", { stdio: "inherit" });

    // Step 3: Setup database
    console.log("🗄️ Setting up database...");
    execSync("npm run db:push", { stdio: "inherit" });

    // Step 4: Create company record
    console.log("🏢 Creating company record...");
    const companyData = {
      name: process.env.COMPANY_NAME!,
      address: "",
      phone: "",
      logoUrl: null,
      headerColor: process.env.HEADER_COLOR || "#2563eb",
      createdAt: new Date(),
      updatedAt: new Date()
    };

    // Add ID if specified
    if (process.env.COMPANY_ID) {
      (companyData as any).id = parseInt(process.env.COMPANY_ID);
    }

    const [company] = await db.insert(companies).values(companyData).returning();
    console.log("✅ Company created:", { id: company.id, name: company.name });

    // Step 5: Setup theme
    console.log("🎨 Configuring theme...");
    if (fs.existsSync("theme.template.json")) {
      const theme = JSON.parse(fs.readFileSync("theme.template.json", "utf-8"));
      theme.primary = process.env.PRIMARY_COLOR || "#2563eb";
      fs.writeFileSync("theme.json", JSON.stringify(theme, null, 2));
      console.log("✅ Theme configured");
    }

    console.log("\n🎉 Setup completed successfully!");
    console.log("\n📋 Next Steps:");
    console.log("1. Start application: npm run dev");
    console.log("2. Create admin user account");
    console.log("3. Customize branding and settings");
    console.log("4. Test all functionality");
    console.log("5. Deploy to production");

  } catch (error) {
    console.error("❌ Setup failed:", error);
    console.log("\nTry running individual steps manually:");
    console.log("- npm install");
    console.log("- npm run db:push"); 
    console.log("- Check environment variables");
    process.exit(1);
  }
}

quickSetup().catch(console.error);
