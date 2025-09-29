# FiveStar Certificate Management Setup

## 🌟 FiveStar Instance Ready!

Your FiveStar certificate management system has been configured with blue branding and is ready for deployment as a separate Replit App.

### ⚡ Quick Setup Steps

#### 1. Create New Replit App
- Create new Replit App named: `fivestar-certificate-management`
- Copy all files from this `fivestar-certificate-management/` directory

#### 2. Add PostgreSQL Database
- In new Replit App: Tools → Database → Add PostgreSQL
- Copy the generated DATABASE_URL

#### 3. Configure Environment Variables
Add these to your new Replit App's Secrets (copy from `.env.fivestar`):

```
DATABASE_URL=<your_new_database_url>
COMPANY_ID=9
COMPANY_NAME=FiveStar
COMPANY_SLUG=fivestar
PRIMARY_COLOR=#2563eb
HEADER_COLOR=#1e40af
APP_NAME=FiveStar Certificate Management
APP_DESCRIPTION=Certificate and training management system for FiveStar
MAILERSEND_API_KEY=<copy_from_main_app>
FROM_EMAIL=<copy_from_main_app>  
SESSION_SECRET=<generate_new_random_secret>
CUSTOM_DOMAIN=fivestar.anytimesafetyservices.com
```

#### 4. Run Automated Setup
```bash
npm run quick-setup
```

#### 5. Test Application
```bash
npm run dev
```

#### 6. Validate Setup
```bash
npm run validate
```

#### 7. Deploy to Production
- Click "Deploy" button in Replit
- Choose "Autoscale" deployment
- Configure custom domain: `fivestar.anytimesafetyservices.com`

## 🎨 FiveStar Configuration

### ✅ Pre-Configured Settings:
- **Company Name**: FiveStar
- **Company ID**: 9
- **Theme**: Professional blue (#2563eb)
- **Custom Domain**: fivestar.anytimesafetyservices.com
- **Branding**: Blue color scheme throughout

### ✅ Features Included:
- Complete LMS system with video streaming
- Certificate management and tracking  
- User management with role-based access
- Email notifications
- PDF generation
- Activity logging
- Power BI integration endpoints

## 🔧 Customization Options

### Update Branding
- Modify `theme.json` for different colors
- Add FiveStar logo to `client/public/` directory
- Update company information after first login

### Email Configuration
- Get MAILERSEND_API_KEY and FROM_EMAIL from main app admin
- Or set up dedicated FiveStar email service

### Domain Setup
- Deploy app to get Replit URL first
- Configure DNS records for `fivestar.anytimesafetyservices.com`
- SSL/HTTPS handled automatically by Replit

## 📊 Migration Notes

- FiveStar starts as a clean instance (no existing data)
- Company record will be created with ID=9 during setup
- Ready for immediate user registration and use
- Completely independent from other client instances

## 🚀 Go Live Checklist

- [ ] New Replit App created: `fivestar-certificate-management`
- [ ] PostgreSQL database added
- [ ] All environment variables configured  
- [ ] `npm run quick-setup` completed successfully
- [ ] Application tested with `npm run dev`
- [ ] Setup validated with `npm run validate`
- [ ] App deployed to production
- [ ] Custom domain configured (optional)
- [ ] FiveStar admin user created
- [ ] System ready for use

**FiveStar Certificate Management System Ready! 🎉**