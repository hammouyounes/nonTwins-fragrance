import { createHash, timingSafeEqual } from "node:crypto"
import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { verifyAdminAuth } from "@/lib/supabase/admin-auth"
import { processTelegramOutbox } from "@/lib/telegram"

function isAuthorizedCronRequest(request: NextRequest): boolean {
  const expectedSecret = process.env.CRON_SECRET?.trim()
  if (!expectedSecret) return false

  const authHeader = request.headers.get("authorization") || ""
  if (!authHeader.startsWith("Bearer ")) return false

  const suppliedToken = authHeader.slice(7).trim()
  if (!suppliedToken) return false

  const expectedDigest = createHash("sha256").update(expectedSecret).digest()
  const suppliedDigest = createHash("sha256").update(suppliedToken).digest()
  return timingSafeEqual(expectedDigest, suppliedDigest)
}

async function isAuthorizedWorkerCaller(request: NextRequest): Promise<boolean> {
  if (isAuthorizedCronRequest(request)) {
    return true
  }

  const adminAuth = await verifyAdminAuth()
  return adminAuth.isAuthenticated && adminAuth.isAdmin
}

function getServiceClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !serviceKey) {
    throw new Error("SERVER_SUPABASE_CONFIG_MISSING")
  }

  return createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

async function handleProcessOutbox(request: NextRequest) {
  try {
    const authorized = await isAuthorizedWorkerCaller(request)
    if (!authorized) {
      return NextResponse.json({ error: "Non autorisé." }, { status: 401 })
    }

    const url = new URL(request.url)
    const rawLimit = Number(url.searchParams.get("limit") || "10")
    const limit = Number.isFinite(rawLimit)
      ? Math.max(1, Math.min(25, Math.floor(rawLimit)))
      : 10

    const supabase = getServiceClient()
    const result = await processTelegramOutbox(supabase, { limit })

    return NextResponse.json({
      ok: !result.error,
      claimed: result.claimed,
      sent: result.sent,
      retried: result.retried,
      failed: result.failed,
    })
  } catch (err: any) {
    console.error("Telegram notification worker route error:", {
      code: err?.message === "SERVER_SUPABASE_CONFIG_MISSING"
        ? "SERVER_SUPABASE_CONFIG_MISSING"
        : "WORKER_ERROR",
    })

    return NextResponse.json(
      { error: "Erreur lors du traitement des notifications." },
      { status: 500 }
    )
  }
}

export async function GET(request: NextRequest) {
  return handleProcessOutbox(request)
}

export async function POST(request: NextRequest) {
  return handleProcessOutbox(request)
}
