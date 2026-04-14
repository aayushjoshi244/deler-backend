import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";
import { env } from "../config/env.js";

const JWKS = createRemoteJWKSet(
  new URL(`${env.SUPABASE_URL}/auth/v1/.well-known/jwks.json`)
);

export interface VerifiedSupabaseToken {
  sub: string;
  email: string | null;
  payload: JWTPayload;
}

export async function verifySupabaseAccessToken(
  token: string
): Promise<VerifiedSupabaseToken> {
  const { payload } = await jwtVerify(token, JWKS, {
    issuer: env.SUPABASE_JWT_ISSUER,
    audience: env.SUPABASE_JWT_AUDIENCE
  });

  const sub = typeof payload.sub === "string" ? payload.sub : "";
  const email = typeof payload.email === "string" ? payload.email : null;

  if (!sub) {
    throw new Error("Token missing sub");
  }

  return {
    sub,
    email,
    payload
  };
}