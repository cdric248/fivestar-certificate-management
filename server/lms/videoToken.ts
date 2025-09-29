import { createHmac, timingSafeEqual } from "crypto";

export interface VideoTokenPayload {
  userId: number;
  courseId: number;
  exp: number; // expiration timestamp in milliseconds
}

/**
 * Create a signed video token for secure video access
 * @param userId - ID of the user requesting access
 * @param courseId - ID of the course video
 * @param expMs - Expiration time in milliseconds from now (default: 5 minutes)
 * @returns signed token string
 */
export function makeVideoToken(userId: number, courseId: number, expMs: number = 5 * 60 * 1000): string {
  const payload: VideoTokenPayload = {
    userId,
    courseId,
    exp: Date.now() + expMs
  };
  
  const secret = process.env.SESSION_SECRET || "development-secret-key";
  const payloadString = JSON.stringify(payload);
  const payloadBase64 = Buffer.from(payloadString).toString('base64url');
  
  // Create HMAC signature
  const hmac = createHmac('sha256', secret);
  hmac.update(payloadBase64);
  const signature = hmac.digest('base64url');
  
  // Combine payload and signature
  return `${payloadBase64}.${signature}`;
}

/**
 * Verify and decode a video token
 * @param token - The signed token to verify
 * @returns decoded payload if valid, null if invalid or expired
 */
export function verifyVideoToken(token: string): VideoTokenPayload | null {
  try {
    const [payloadBase64, signature] = token.split('.');
    if (!payloadBase64 || !signature) {
      return null;
    }
    
    const secret = process.env.SESSION_SECRET || "development-secret-key";
    
    // Verify signature
    const hmac = createHmac('sha256', secret);
    hmac.update(payloadBase64);
    const expectedSignature = hmac.digest('base64url');
    
    // Use timing-safe comparison to prevent timing attacks
    const signatureBuffer = Buffer.from(signature, 'base64url');
    const expectedBuffer = Buffer.from(expectedSignature, 'base64url');
    
    if (signatureBuffer.length !== expectedBuffer.length || !timingSafeEqual(signatureBuffer, expectedBuffer)) {
      return null;
    }
    
    // Decode payload
    const payloadString = Buffer.from(payloadBase64, 'base64url').toString('utf8');
    const payload: VideoTokenPayload = JSON.parse(payloadString);
    
    // Check expiration
    if (Date.now() > payload.exp) {
      return null;
    }
    
    // Validate payload structure
    if (typeof payload.userId !== 'number' || 
        typeof payload.courseId !== 'number' || 
        typeof payload.exp !== 'number') {
      return null;
    }
    
    return payload;
  } catch (error) {
    // Any error in parsing or verification should return null
    return null;
  }
}

/**
 * Check if a token is expired without full verification
 * @param token - The token to check
 * @returns true if expired, false if valid or unparseable
 */
export function isTokenExpired(token: string): boolean {
  try {
    const [payloadBase64] = token.split('.');
    if (!payloadBase64) {
      return true;
    }
    
    const payloadString = Buffer.from(payloadBase64, 'base64url').toString('utf8');
    const payload = JSON.parse(payloadString);
    
    return Date.now() > payload.exp;
  } catch {
    return true;
  }
}

/**
 * Extract token info without verification (for debugging/logging)
 * @param token - The token to inspect
 * @returns partial payload info or null
 */
export function inspectToken(token: string): Pick<VideoTokenPayload, 'userId' | 'courseId'> | null {
  try {
    const [payloadBase64] = token.split('.');
    if (!payloadBase64) {
      return null;
    }
    
    const payloadString = Buffer.from(payloadBase64, 'base64url').toString('utf8');
    const payload: VideoTokenPayload = JSON.parse(payloadString);
    
    return {
      userId: payload.userId,
      courseId: payload.courseId
    };
  } catch {
    return null;
  }
}