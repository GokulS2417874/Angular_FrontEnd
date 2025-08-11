/**
 * JWT Token Models for Healthcare Management System
 */

export interface DecodedToken {
  // Standard JWT claims
  sub?: string;           // Subject (User ID)
  iss?: string;           // Issuer
  aud?: string;           // Audience
  exp: number;            // Expiration time (Unix timestamp)
  iat?: number;           // Issued at time
  nbf?: number;           // Not before

  // Healthcare system specific claims
  userId?: string | number;
  userName?: string;
  name?: string;
  email?: string;
  role?: string;
  
  // Any additional custom claims your backend might include
  [key: string]: any;
} 