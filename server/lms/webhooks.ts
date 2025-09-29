import { createHmac } from "crypto";
import { db } from "@db";
import { lmsWebhookEndpoints } from "@db/schema";
import { eq, and } from "drizzle-orm";

export interface WebhookPayload {
  event: string;
  timestamp: string;
  companyId: number;
  data: Record<string, any>;
}

export interface WebhookDeliveryResult {
  success: boolean;
  statusCode?: number;
  error?: string;
  attempt: number;
}

/**
 * Create HMAC signature for webhook payload
 */
function createWebhookSignature(payload: string, secret: string): string {
  const hmac = createHmac('sha256', secret);
  hmac.update(payload);
  return hmac.digest('base64');
}

/**
 * Deliver webhook with retry logic
 */
async function deliverWebhook(
  url: string, 
  payload: WebhookPayload, 
  secret: string,
  maxRetries: number = 3
): Promise<WebhookDeliveryResult> {
  const payloadString = JSON.stringify(payload);
  const signature = createWebhookSignature(payloadString, secret);
  
  const headers = {
    'Content-Type': 'application/json',
    'X-Signature': signature,
    'X-Event': payload.event,
    'X-Timestamp': payload.timestamp,
    'User-Agent': 'CertTrackerLMS-Webhook/1.0'
  };

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000); // 10 second timeout
      
      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: payloadString,
        signal: controller.signal
      });
      
      clearTimeout(timeoutId);
      
      if (response.ok) {
        return {
          success: true,
          statusCode: response.status,
          attempt
        };
      } else {
        // Don't retry on 4xx errors (client errors)
        if (response.status >= 400 && response.status < 500) {
          return {
            success: false,
            statusCode: response.status,
            error: `Client error: ${response.status} ${response.statusText}`,
            attempt
          };
        }
        
        // Retry on 5xx errors (server errors)
        if (attempt === maxRetries) {
          return {
            success: false,
            statusCode: response.status,
            error: `Server error after ${maxRetries} attempts: ${response.status} ${response.statusText}`,
            attempt
          };
        }
      }
    } catch (error) {
      if (attempt === maxRetries) {
        return {
          success: false,
          error: `Network error after ${maxRetries} attempts: ${error instanceof Error ? error.message : 'Unknown error'}`,
          attempt
        };
      }
    }
    
    // Exponential backoff: wait 1s, 2s, 4s
    if (attempt < maxRetries) {
      const delay = Math.pow(2, attempt - 1) * 1000;
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
  
  return {
    success: false,
    error: 'Unexpected error in webhook delivery',
    attempt: maxRetries
  };
}

/**
 * Emit an event to all configured webhook endpoints for a company
 */
export async function emitEvent(
  companyId: number, 
  eventName: string, 
  eventData: Record<string, any>
): Promise<WebhookDeliveryResult[]> {
  try {
    // Get all active webhook endpoints for this company that listen to this event
    const endpoints = await db
      .select()
      .from(lmsWebhookEndpoints)
      .where(
        and(
          eq(lmsWebhookEndpoints.companyId, companyId),
          eq(lmsWebhookEndpoints.isActive, true)
        )
      );
    
    if (endpoints.length === 0) {
      console.log(`No webhook endpoints configured for company ${companyId} and event ${eventName}`);
      return [];
    }
    
    // Filter endpoints that listen to this event
    const relevantEndpoints = endpoints.filter(endpoint => 
      endpoint.events.includes(eventName) || endpoint.events.includes('*')
    );
    
    if (relevantEndpoints.length === 0) {
      console.log(`No webhook endpoints listening for event ${eventName} in company ${companyId}`);
      return [];
    }
    
    const payload: WebhookPayload = {
      event: eventName,
      timestamp: new Date().toISOString(),
      companyId,
      data: eventData
    };
    
    console.log(`Delivering webhook event ${eventName} to ${relevantEndpoints.length} endpoints for company ${companyId}`);
    
    // Deliver webhooks in parallel
    const deliveryPromises = relevantEndpoints.map(endpoint =>
      deliverWebhook(endpoint.url, payload, endpoint.secret)
    );
    
    const results = await Promise.all(deliveryPromises);
    
    // Log results
    results.forEach((result, index) => {
      const endpoint = relevantEndpoints[index];
      if (result.success) {
        console.log(`Webhook delivered successfully to ${endpoint.url} (attempt ${result.attempt})`);
      } else {
        console.error(`Webhook delivery failed to ${endpoint.url}: ${result.error} (attempt ${result.attempt})`);
      }
    });
    
    return results;
  } catch (error) {
    console.error(`Error emitting webhook event ${eventName} for company ${companyId}:`, error);
    return [{
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
      attempt: 1
    }];
  }
}

/**
 * Emit quiz passed event
 */
export async function emitQuizPassedEvent(
  companyId: number,
  userId: number,
  courseId: number,
  assignmentId: number,
  scorePercent: number,
  attemptData: Record<string, any>
): Promise<WebhookDeliveryResult[]> {
  return emitEvent(companyId, 'quiz_passed', {
    userId,
    courseId,
    assignmentId,
    scorePercent,
    attempt: attemptData,
    passedAt: new Date().toISOString()
  });
}

/**
 * Emit course completed event
 */
export async function emitCourseCompletedEvent(
  companyId: number,
  userId: number,
  courseId: number,
  assignmentId: number,
  completionData: Record<string, any>
): Promise<WebhookDeliveryResult[]> {
  return emitEvent(companyId, 'course_completed', {
    userId,
    courseId,
    assignmentId,
    completionData,
    completedAt: new Date().toISOString()
  });
}

/**
 * Test webhook endpoint connectivity
 */
export async function testWebhookEndpoint(
  url: string,
  secret: string,
  companyId: number
): Promise<WebhookDeliveryResult> {
  const testPayload: WebhookPayload = {
    event: 'test',
    timestamp: new Date().toISOString(),
    companyId,
    data: {
      message: 'This is a test webhook from CertTracker LMS',
      testId: Math.random().toString(36).substring(7)
    }
  };
  
  return deliverWebhook(url, testPayload, secret, 1); // Only one attempt for test
}

/**
 * Verify webhook signature
 */
export function verifyWebhookSignature(
  payload: string,
  signature: string,
  secret: string
): boolean {
  try {
    const expectedSignature = createWebhookSignature(payload, secret);
    
    // Use timing-safe comparison
    const signatureBuffer = Buffer.from(signature, 'base64');
    const expectedBuffer = Buffer.from(expectedSignature, 'base64');
    
    if (signatureBuffer.length !== expectedBuffer.length) {
      return false;
    }
    
    let result = 0;
    for (let i = 0; i < signatureBuffer.length; i++) {
      result |= signatureBuffer[i] ^ expectedBuffer[i];
    }
    
    return result === 0;
  } catch {
    return false;
  }
}