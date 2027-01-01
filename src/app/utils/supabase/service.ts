import "server-only";
import { createClient } from "@supabase/supabase-js";

// Skips every database rule. Check who is asking before using it, and never
// return its data to the browser unfiltered.
export function createServiceClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  );
}
