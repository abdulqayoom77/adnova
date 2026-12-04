import { getAuth } from "@/modules/auth";

/** Better Auth endpoints (sign-up, sign-in, sign-out, session …) under /api/auth/*. */
export function GET(request: Request): Promise<Response> {
  return getAuth().handler(request);
}

export function POST(request: Request): Promise<Response> {
  return getAuth().handler(request);
}
