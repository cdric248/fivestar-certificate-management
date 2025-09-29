import { type Certificate, type User, certificationOfferings, type Company, notificationRecipients, users } from "@db/schema";
import { eq } from "drizzle-orm";
import { db } from "@db";
import { MailerSend, EmailParams, Sender, Recipient } from 'mailersend';
// SendGrid removed due to terms of service changes

// MailerSend configuration (primary)
const MAILERSEND_AVAILABLE = !!process.env.MAILERSEND_API_KEY;
let mailerSend: MailerSend | null = null;

if (MAILERSEND_AVAILABLE) {
  mailerSend = new MailerSend({
    apiKey: process.env.MAILERSEND_API_KEY!,
  });
}

// Note: SendGrid removed due to terms of service changes

// Use environment variable for FROM_EMAIL with fallback
const FROM_EMAIL = process.env.MAILERSEND_FROM_EMAIL || 'certifications@anytimesafetyservices.com';
const FROM_NAME = process.env.MAILERSEND_FROM_NAME || 'Certificate Management System';

console.log('Email provider configured:', {
  mailersend: MAILERSEND_AVAILABLE,
  fromEmail: FROM_EMAIL
});

async function sendViaMailerSend(to: string, subject: string, text: string, html?: string) {
  if (!mailerSend) throw new Error('MailerSend not configured');
  
  const sentFrom = new Sender(FROM_EMAIL, FROM_NAME);
  const recipients = [new Recipient(to)];

  const emailParams = new EmailParams()
    .setFrom(sentFrom)
    .setTo(recipients)
    .setSubject(subject)
    .setText(text)
    .setHtml(html || text);

  console.log('Sending via MailerSend...');
  const response = await mailerSend.email.send(emailParams);
  console.log('MailerSend success:', response);
  return { success: true, error: null, details: null };
}

// SendGrid removed due to terms of service changes

export async function sendEmail(to: string, subject: string, text: string, html?: string) {
  if (!to) {
    console.error('No recipient email provided');
    return { 
      success: false, 
      error: 'No recipient email provided',
      details: null
    };
  }

  console.log('Attempting to send email:', {
    to: to,
    from: FROM_EMAIL,
    subject: subject
  });

  // Try MailerSend if available
  if (MAILERSEND_AVAILABLE && mailerSend) {
    try {
      return await sendViaMailerSend(to, subject, text, html);
    } catch (error: any) {
      console.warn('MailerSend failed:', error.body?.message || error.message);
      
      // Check for trial account restriction (MS42225)
      if (error.body?.message?.includes('MS42225') || error.body?.message?.includes('administrator\'s email')) {
        console.log('MailerSend trial account detected - can only send to administrator email');
        // For trial accounts, send to the FROM_EMAIL instead as a workaround
        if (to !== FROM_EMAIL) {
          console.log(`Redirecting email from ${to} to administrator email ${FROM_EMAIL} due to trial restrictions`);
          try {
            return await sendViaMailerSend(FROM_EMAIL, `[REDIRECTED] ${subject}`, 
              `This email was intended for: ${to}\n\n${text}`, 
              html ? `<p><strong>This email was intended for:</strong> ${to}</p>${html}` : undefined);
          } catch (retryError: any) {
            console.error('Failed to send to administrator email:', retryError.body?.message || retryError.message);
          }
        }
      }
      
      // Check if it's the MS42212 domain verification error  
      if (error.body?.message?.includes('MS42212') || error.body?.message?.includes('verified domains')) {
        console.log('MailerSend domain restriction detected - account pending approval');
        
        return { 
          success: false, 
          error: `MailerSend account pending approval. Can only send to your verified domain (${FROM_EMAIL.split('@')[1]}) until account is fully approved.`,
          details: {
            type: "ACCOUNT_APPROVAL_PENDING",
            steps: [
              "1. Log into your MailerSend dashboard",
              "2. Look for account approval status or notifications",
              "3. Complete any required account verification steps",
              "4. Contact MailerSend support if needed: support@mailersend.com",
              "5. For immediate testing, use an email address with your domain: " + FROM_EMAIL.split('@')[1]
            ],
            suggestion: `Try testing with an email like test@${FROM_EMAIL.split('@')[1]} or admin@${FROM_EMAIL.split('@')[1]}`
          }
        };
      }
      
      // Handle other MailerSend errors normally
      return { 
        success: false, 
        error: error.body?.message || error.message || 'Failed to send email',
        details: error.body ? {
          type: "MAILERSEND_ERROR",
          apiError: error.body
        } : null
      };
    }
  }

  // No email service available
  return { 
    success: false, 
    error: 'MailerSend not configured. Please set MAILERSEND_API_KEY environment variable.',
    details: null
  };
}

export async function sendWelcomeEmail(user: User, temporaryPassword: string, companyName: string): Promise<{ success: boolean; error: string | null; details: any }> {
  if (!user.email) {
    return { success: false, error: 'User has no email address', details: null };
  }

  const subject = `Welcome to ${companyName} - Your Account Details`;
  
  const text = `Welcome to ${companyName}!

Your account has been created successfully. Here are your login details:

Employee Number: ${user.employeeNumber}
Temporary Password: ${temporaryPassword}

Please log in to the system and change your password immediately for security purposes.

If you have any questions, please contact your administrator.

Best regards,
Anytime Safety Services`;

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #f9f9f9;">
      <div style="background-color: white; padding: 30px; border-radius: 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.1);">
        <h1 style="color: #2563eb; margin-bottom: 20px;">Welcome to ${companyName}!</h1>
        
        <p style="font-size: 16px; line-height: 1.6; color: #374151;">
          Your account has been created successfully. Here are your login details:
        </p>
        
        <div style="background-color: #f3f4f6; padding: 20px; border-radius: 8px; margin: 20px 0;">
          <p style="margin: 8px 0; font-weight: bold;"><strong>Employee Number:</strong> ${user.employeeNumber}</p>
          <p style="margin: 8px 0; font-weight: bold;"><strong>Temporary Password:</strong> ${temporaryPassword}</p>
        </div>
        
        <p style="font-size: 16px; line-height: 1.6; color: #374151;">
          Please log in to the system and change your password immediately for security purposes.
        </p>
        
        <p style="font-size: 16px; line-height: 1.6; color: #374151;">
          If you have any questions, please contact your administrator.
        </p>
        
        <div style="margin-top: 30px; padding-top: 20px; border-top: 1px solid #e5e7eb;">
          <p style="color: #6b7280; font-size: 14px;">
            Best regards,<br>
            Anytime Safety Services
          </p>
        </div>
      </div>
    </div>
  `;

  return await sendEmail(user.email, subject, text, html);
}

export async function sendPasswordResetEmail(user: User, newPassword: string, companyName: string, includePassword: boolean = true): Promise<{ success: boolean; error: string | null; details: any }> {
  if (!user.email) {
    return { success: false, error: 'User has no email address', details: null };
  }

  const subject = `Password Reset - ${companyName}`;
  
  const text = includePassword 
    ? `Hello ${user.firstName} ${user.lastName},

Your password has been reset by an administrator. Here are your new login details:

Employee Number: ${user.employeeNumber}
New Password: ${newPassword}

Please log in to the system and change your password immediately for security purposes.

If you did not request this password reset, please contact your administrator immediately.

Best regards,
Anytime Safety Services`
    : `Hello ${user.firstName} ${user.lastName},

Your password has been reset by an administrator. 

Employee Number: ${user.employeeNumber}

Your new password has been set. Please contact your administrator if you need assistance logging in.

If you did not request this password reset, please contact your administrator immediately.

Best regards,
Anytime Safety Services`;

  const html = includePassword 
    ? `<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #f9f9f9;">
      <div style="background-color: white; padding: 30px; border-radius: 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.1);">
        <h1 style="color: #dc2626; margin-bottom: 20px;">Password Reset - ${companyName}</h1>
        
        <p style="font-size: 16px; line-height: 1.6; color: #374151;">
          Hello ${user.firstName} ${user.lastName},
        </p>
        
        <p style="font-size: 16px; line-height: 1.6; color: #374151;">
          Your password has been reset by an administrator. Here are your new login details:
        </p>
        
        <div style="background-color: #fef3c7; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #f59e0b;">
          <p style="margin: 8px 0; font-weight: bold;"><strong>Employee Number:</strong> ${user.employeeNumber}</p>
          <p style="margin: 8px 0; font-weight: bold;"><strong>New Password:</strong> ${newPassword}</p>
        </div>
        
        <p style="font-size: 16px; line-height: 1.6; color: #374151;">
          Please log in to the system and change your password immediately for security purposes.
        </p>
        
        <p style="font-size: 16px; line-height: 1.6; color: #dc2626; font-weight: bold;">
          If you did not request this password reset, please contact your administrator immediately.
        </p>
        
        <div style="margin-top: 30px; padding-top: 20px; border-top: 1px solid #e5e7eb;">
          <p style="color: #6b7280; font-size: 14px;">
            Best regards,<br>
            Anytime Safety Services
          </p>
        </div>
      </div>
    </div>`
    : `<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #f9f9f9;">
      <div style="background-color: white; padding: 30px; border-radius: 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.1);">
        <h1 style="color: #dc2626; margin-bottom: 20px;">Password Reset - ${companyName}</h1>
        
        <p style="font-size: 16px; line-height: 1.6; color: #374151;">
          Hello ${user.firstName} ${user.lastName},
        </p>
        
        <p style="font-size: 16px; line-height: 1.6; color: #374151;">
          Your password has been reset by an administrator.
        </p>
        
        <div style="background-color: #fef3c7; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #f59e0b;">
          <p style="margin: 8px 0; font-weight: bold;"><strong>Employee Number:</strong> ${user.employeeNumber}</p>
        </div>
        
        <p style="font-size: 16px; line-height: 1.6; color: #374151;">
          Your new password has been set. Please contact your administrator if you need assistance logging in.
        </p>
        
        <p style="font-size: 16px; line-height: 1.6; color: #dc2626; font-weight: bold;">
          If you did not request this password reset, please contact your administrator immediately.
        </p>
        
        <div style="margin-top: 30px; padding-top: 20px; border-top: 1px solid #e5e7eb;">
          <p style="color: #6b7280; font-size: 14px;">
            Best regards,<br>
            Anytime Safety Services
          </p>
        </div>
      </div>
    </div>`;

  return await sendEmail(user.email, subject, text, html);
}export async function sendExpirationNotifications(certificates: (Certificate & { user: User | null; offering: { name: string } | null; company: Company | null })[]): Promise<{ success: boolean; error: string | null; details: any }[]> {
  const results: { success: boolean; error: string | null; details: any }[] = [];

  for (const cert of certificates) {
    if (!cert.user?.email) {
      results.push({ success: false, error: "User has no email address", details: null });
      continue;
    }

    const subject = `Certificate Expiring Soon - ${cert.offering?.name}`;
    
    const expiryDate = new Date(cert.expiryDate).toLocaleDateString();
    
    const text = `Hello ${cert.user.firstName} ${cert.user.lastName},

Your ${cert.offering?.name} certificate is expiring soon.

Certificate Details:
- Certificate: ${cert.offering?.name}
- Expiry Date: ${expiryDate}
- Company: ${cert.company?.name}

Please contact your administrator to renew this certificate before it expires.

Best regards,
Anytime Safety Services`;

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #f9f9f9;">
        <div style="background-color: white; padding: 30px; border-radius: 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.1);">
          <h1 style="color: #f59e0b; margin-bottom: 20px;">Certificate Expiring Soon</h1>
          
          <p style="font-size: 16px; line-height: 1.6; color: #374151;">
            Hello ${cert.user.firstName} ${cert.user.lastName},
          </p>
          
          <p style="font-size: 16px; line-height: 1.6; color: #374151;">
            Your ${cert.offering?.name} certificate is expiring soon.
          </p>
          
          <div style="background-color: #fef3c7; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #f59e0b;">
            <h3 style="margin: 0 0 10px 0; color: #92400e;">Certificate Details:</h3>
            <p style="margin: 8px 0;"><strong>Certificate:</strong> ${cert.offering?.name}</p>
            <p style="margin: 8px 0;"><strong>Expiry Date:</strong> ${expiryDate}</p>
            <p style="margin: 8px 0;"><strong>Company:</strong> ${cert.company?.name}</p>
          </div>
          
          <p style="font-size: 16px; line-height: 1.6; color: #374151;">
            Please contact your administrator to renew this certificate before it expires.
          </p>
          
          <div style="margin-top: 30px; padding-top: 20px; border-top: 1px solid #e5e7eb;">
            <p style="color: #6b7280; font-size: 14px;">
              Best regards,<br>
              Anytime Safety Services
            </p>
          </div>
        </div>
      </div>
    `;

    const result = await sendEmail(cert.user.email, subject, text, html);
    results.push(result);
  }

  return results;
}
