import { createServerClient } from "@/lib/supabase/server"
import type { User } from "@supabase/supabase-js"

export interface AdminAuthResult {
  isAuthenticated: boolean
  isAdmin: boolean
  user: User | null
  error?: string
}

/**
 * Server-side helper to verify that the incoming request is authenticated
 * and that the user holds the 'admin' role in the profiles table.
 *
 * Checks both public.is_admin() RPC function and the profiles table role column.
 */
export async function verifyAdminAuth(): Promise<AdminAuthResult> {
  try {
    const supabase = await createServerClient()

    // 1. Validate auth token securely with Supabase Auth server
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser()

    if (userError || !user) {
      return {
        isAuthenticated: false,
        isAdmin: false,
        user: null,
      }
    }

    // 2. Try public.is_admin() RPC function first
    try {
      const { data: rpcIsAdmin, error: rpcError } = await supabase.rpc(
        "is_admin"
      )

      if (!rpcError && typeof rpcIsAdmin === "boolean") {
        return {
          isAuthenticated: true,
          isAdmin: rpcIsAdmin,
          user,
        }
      }
    } catch {
      // If RPC is unavailable or throws, fallback to direct profiles table lookup
    }

    // 3. Fallback: Query profiles table directly
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single()

    if (profileError || !profile) {
      return {
        isAuthenticated: true,
        isAdmin: false,
        user,
        error: "Profile not found or inaccessible via RLS",
      }
    }

    const isAdmin = profile.role === "admin"

    return {
      isAuthenticated: true,
      isAdmin,
      user,
    }
  } catch (err: any) {
    return {
      isAuthenticated: false,
      isAdmin: false,
      user: null,
      error: err?.message || "Unexpected authentication error",
    }
  }
}
