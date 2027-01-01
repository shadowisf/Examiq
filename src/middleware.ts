import { updateSession } from "@/app/utils/supabase/middleware";
import { type NextRequest } from "next/server";

// This file has to be in src/, next to app/. In the project root Next.js
// ignores it, and sessions are never refreshed.
export async function middleware(request: NextRequest) {
  return await updateSession(request);
}

export const config = {
  matcher: [
    // every path except static files and images
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
