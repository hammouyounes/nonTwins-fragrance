import { createClient } from "@supabase/supabase-js"

/**
 * Creates a server-only Supabase client using SUPABASE_SERVICE_ROLE_KEY.
 * Never import or call this from client components.
 */
export function createServiceRoleClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !serviceKey) {
    throw new Error("SERVER_SUPABASE_CONFIG_MISSING")
  }

  return createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}
