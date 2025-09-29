# FiveStar Certificate Management System

## 🎯 Complete Learning Management & Certificate System

A comprehensive certificate and training management platform designed specifically for FiveStar. Features complete LMS functionality, certificate tracking, and professional blue branding.

## ⚡ Quick Start (5 minutes!)

### 1. Import to Replit
- Go to replit.com → Create App → Import from GitHub
- Use this repository URL
- Name your app: `fivestar-certificate-management`

### 2. Add Database
- Go to Tools → Database
- Add PostgreSQL database
- Copy DATABASE_URL to Secrets

### 3. Configure FiveStar Settings
Add these to your Replit Secrets:

```bash
# Required
DATABASE_URL=<your_postgres_url>
COMPANY_NAME="FiveStar"
COMPANY_SLUG="fivestar"
COMPANY_ID=9

# FiveStar Branding (Professional Blue)
PRIMARY_COLOR="#2563eb"
HEADER_COLOR="#1e40af"

# Email Configuration
MAILERSEND_API_KEY=<your_mailersend_key>
FROM_EMAIL=<your_email>
SESSION_SECRET=<random_32_char_string>

# Custom Domain (Optional)
CUSTOM_DOMAIN="fivestar.anytimesafetyservices.com"
```

### 4. Run Setup
```bash
npm run quick-setup
```

### 5. Start & Test
```bash
npm run dev
```

That's it! FiveStar now has their own independent certificate management system with professional blue branding!

## 🌟 Features

### ✅ Complete LMS System
- Course creation and management
- Video streaming with security
- Quizzes and assessments
- Progress tracking

### ✅ Certificate Management
- Digital certificate generation
- Expiration tracking and alerts
- Bulk import/export
- PDF generation

### ✅ User Management
- Role-based access (Admin, Employee)
- Company-specific user isolation
- Authentication and security

### ✅ Reporting & Analytics
- Certificate status reports
- User progress analytics
- Power BI integration ready
- Activity logging

### ✅ Email Notifications
- Expiration alerts
- Welcome emails
- Custom templates

## 🎨 Customization

### Branding
- Update `PRIMARY_COLOR` and `HEADER_COLOR`
- Add logo files to `client/public/`
- Customize `theme.json`

### FiveStar Domain
- Deploy via Replit's Deploy button
- Configure custom domain: `fivestar.anytimesafetyservices.com`
- SSL automatically handled

### Features
- Enable/disable modules in code
- Customize email templates
- Add client-specific workflows

## 🏗️ Architecture

### Frontend
- React with TypeScript
- Tailwind CSS + shadcn/ui
- Responsive design
- Modern UI components

### Backend  
- Express.js API
- PostgreSQL database
- Drizzle ORM
- RESTful endpoints

### Infrastructure
- Replit hosting
- Auto-scaling
- Built-in SSL
- Automatic backups

## 🚀 Deployment

### Development
```bash
npm run dev  # Starts on localhost
```

### Production
1. Click "Deploy" in Replit
2. Choose "Autoscale" 
3. Configure custom domain (optional)
4. Deploy!

## 📞 Support

### Template Issues
- Check setup scripts ran successfully
- Verify all environment variables
- Review database connectivity

### Platform Issues  
- Replit documentation
- Community forums
- Support tickets

### Customization Help
- Modify theme files for branding
- Update company info in database
- Add custom features as needed

## 🔒 Security

### Data Isolation
- Each client has separate database
- No shared data between instances
- Independent authentication

### Best Practices
- Environment variables for secrets
- SSL/HTTPS everywhere
- Regular security updates
- Audit logging

---

## 📋 Quick Reference

### Environment Variables
```
DATABASE_URL        # Required - PostgreSQL connection
COMPANY_NAME        # Required - Client company name  
COMPANY_SLUG        # Required - URL-safe identifier
PRIMARY_COLOR       # Optional - Brand color (#hex)
HEADER_COLOR        # Optional - Header background
MAILERSEND_API_KEY  # Required - Email service
FROM_EMAIL          # Required - Sender address
SESSION_SECRET      # Required - Security token
```

### Scripts
```bash
npm run quick-setup    # One-time setup
npm run dev           # Development server
npm run build         # Production build  
npm run db:push       # Database migrations
```

### URLs
```
Development:  http://localhost:5000
Production:   https://your-app.replit.app
Custom:       https://client.yourdomain.com
```

Made with ❤️ for easy client onboarding!
