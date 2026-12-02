import { createHash } from "node:crypto"
import { NextRequest, NextResponse } from "next/server"
import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import { processTelegramOutbox } from "@/lib/telegram"

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const PHONE_ALLOWED_CHARS_REGEX = /^\+?[0-9\s().-]+$/
const IDEMPOTENCY_KEY_REGEX = /^[a-zA-Z0-9_-]{16,64}$/

const MAX_ITEMS_PER_ORDER = 20
const MAX_QUANTITY_PER_ITEM = 20
const RATE_LIMIT_WINDOW_SECONDS = 60
const RATE_LIMIT_WINDOW_MS = RATE_LIMIT_WINDOW_SECONDS * 1000
const RATE_LIMIT_MAX_REQUESTS = 5
const MAX_TRACKED_IPS = 2_000
const IDEMPOTENCY_TTL_MS = 5 * 60_000
const MAX_IDEMPOTENCY_ENTRIES = 500

// Secondary fallback store used only if persistent DB rate-limit check fails unexpectedly
const fallbackRateLimitStore = new Map<string, number[]>()

// Secondary fallback store used only if persistent DB idempotency table is unavailable
const fallbackIdempotencyStore = new Map<
  string,
  { expiresAt: number; payload: Record<string, unknown> }
>()

interface RawOrderItemInput {
  product_id?: unknown
  variant_id?: unknown
  quantity?: unknown
}

interface ValidatedOrderItem {
  product_id: string
  variant_id: string
  quantity: number
}

function getClientIp(request: NextRequest): string {
  const forwardedFor = request.headers.get("x-forwarded-for")
  if (forwardedFor) {
    const firstIp = forwardedFor.split(",")[0]?.trim()
    if (firstIp) return firstIp
  }

  const realIp = request.headers.get("x-real-ip")?.trim()
  if (realIp) return realIp

  return "unknown"
}

function hashClientKey(ip: string): string {
  const salt = (process.env.SUPABASE_SERVICE_ROLE_KEY || "nontwins-rl").slice(-16)
  return createHash("sha256").update(`${ip}:${salt}`).digest("hex")
}

function hashScopedIdempotencyKey(keyHash: string, rawKey: string): string {
  return createHash("sha256").update(`${keyHash}:${rawKey}`).digest("hex")
}

async function getPersistentIdempotentResponse(
  supabase: SupabaseClient,
  scopedKeyHash: string
): Promise<Record<string, unknown> | null> {
  try {
    const { data, error } = await supabase
      .from("order_idempotency_keys")
      .select("response_payload, expires_at")
      .eq("scoped_key_hash", scopedKeyHash)
      .maybeSingle()

    if (error) {
      const mem = fallbackIdempotencyStore.get(scopedKeyHash)
      if (mem && mem.expiresAt > Date.now()) return mem.payload
      if (mem) fallbackIdempotencyStore.delete(scopedKeyHash)
      return null
    }

    if (!data) return null

    const expiresAtMs = new Date(data.expires_at).getTime()
    if (!Number.isFinite(expiresAtMs) || expiresAtMs <= Date.now()) {
      await supabase
        .from("order_idempotency_keys")
        .delete()
        .eq("scoped_key_hash", scopedKeyHash)
      return null
    }

    return data.response_payload as Record<string, unknown>
  } catch {
    const mem = fallbackIdempotencyStore.get(scopedKeyHash)
    return mem && mem.expiresAt > Date.now() ? mem.payload : null
  }
}

async function savePersistentIdempotentResponse(
  supabase: SupabaseClient,
  scopedKeyHash: string,
  orderId: string,
  payload: Record<string, unknown>
): Promise<void> {
  const expiresAtIso = new Date(Date.now() + IDEMPOTENCY_TTL_MS).toISOString()

  try {
    // Prune expired records opportunistically
    await supabase
      .from("order_idempotency_keys")
      .delete()
      .lt("expires_at", new Date().toISOString())

    const { error } = await supabase.from("order_idempotency_keys").upsert({
      scoped_key_hash: scopedKeyHash,
      order_id: orderId,
      response_payload: payload,
      expires_at: expiresAtIso,
    })

    if (!error) return
  } catch {
    // Fallback to process memory only if persistent storage is unavailable
  }

  if (fallbackIdempotencyStore.size >= MAX_IDEMPOTENCY_ENTRIES) {
    const now = Date.now()
    for (const [k, v] of fallbackIdempotencyStore.entries()) {
      if (v.expiresAt <= now) fallbackIdempotencyStore.delete(k)
    }
  }
  fallbackIdempotencyStore.set(scopedKeyHash, {
    expiresAt: Date.now() + IDEMPOTENCY_TTL_MS,
    payload,
  })
}

function checkFallbackInMemoryRateLimit(keyHash: string): {
  allowed: boolean
  retryAfterSec: number
} {
  const now = Date.now()
  const cutoff = now - RATE_LIMIT_WINDOW_MS

  if (fallbackRateLimitStore.size > MAX_TRACKED_IPS) {
    for (const [key, timestamps] of fallbackRateLimitStore.entries()) {
      const recent = timestamps.filter((ts) => ts > cutoff)
      if (recent.length === 0) {
        fallbackRateLimitStore.delete(key)
      } else {
        fallbackRateLimitStore.set(key, recent)
      }
    }
  }

  const existing = (fallbackRateLimitStore.get(keyHash) || []).filter(
    (ts) => ts > cutoff
  )

  if (existing.length >= RATE_LIMIT_MAX_REQUESTS) {
    const oldestInWindow = existing[0] ?? now
    const retryAfterSec = Math.max(
      1,
      Math.ceil((oldestInWindow + RATE_LIMIT_WINDOW_MS - now) / 1000)
    )
    fallbackRateLimitStore.set(keyHash, existing)
    return { allowed: false, retryAfterSec }
  }

  existing.push(now)
  fallbackRateLimitStore.set(keyHash, existing)
  return { allowed: true, retryAfterSec: 0 }
}

async function checkPersistentRateLimit(
  supabase: SupabaseClient,
  keyHash: string
): Promise<{ allowed: boolean; retryAfterSec: number }> {
  try {
    const { data, error } = await supabase.rpc("check_order_rate_limit", {
      p_key_hash: keyHash,
      p_max_requests: RATE_LIMIT_MAX_REQUESTS,
      p_window_seconds: RATE_LIMIT_WINDOW_SECONDS,
    })

    if (error || !data || typeof data !== "object") {
      console.error("Persistent rate-limit RPC error, using fallback:", {
        code: error?.code || "UNKNOWN",
      })
      return checkFallbackInMemoryRateLimit(keyHash)
    }

    const result = data as { allowed?: unknown; retry_after_sec?: unknown }
    return {
      allowed: result.allowed !== false,
      retryAfterSec: Math.max(0, Number(result.retry_after_sec) || 0),
    }
  } catch {
    return checkFallbackInMemoryRateLimit(keyHash)
  }
}

function getServiceOrderClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !serviceKey) {
    throw new Error("SERVER_SUPABASE_CONFIG_MISSING")
  }

  return createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

function mapRpcErrorToResponse(errorMessage: string): {
  status: number
  message: string
} {
  if (errorMessage.startsWith("INVALID_CUSTOMER_NAME")) {
    return { status: 400, message: "Veuillez renseigner un nom complet valide." }
  }
  if (errorMessage.startsWith("INVALID_CUSTOMER_PHONE")) {
    return { status: 400, message: "Veuillez renseigner un numéro de téléphone valide." }
  }
  if (errorMessage.startsWith("INVALID_DELIVERY_ADDRESS")) {
    return {
      status: 400,
      message: "Veuillez renseigner une adresse de livraison complète.",
    }
  }
  if (
    errorMessage.startsWith("EMPTY_ITEMS") ||
    errorMessage.startsWith("TOO_MANY_ITEMS") ||
    errorMessage.startsWith("INVALID_QUANTITY")
  ) {
    return { status: 400, message: "Les quantités ou articles demandés sont invalides." }
  }
  if (
    errorMessage.startsWith("PRODUCT_NOT_FOUND") ||
    errorMessage.startsWith("VARIANT_NOT_FOUND") ||
    errorMessage.startsWith("VARIANT_PRODUCT_MISMATCH")
  ) {
    return {
      status: 400,
      message: "Un produit ou format sélectionné n'est plus valide.",
    }
  }
  if (
    errorMessage.startsWith("PRODUCT_INACTIVE") ||
    errorMessage.startsWith("VARIANT_UNAVAILABLE") ||
    errorMessage.startsWith("INVALID_VARIANT_PRICE") ||
    errorMessage.startsWith("INVALID_ORDER_TOTAL")
  ) {
    return {
      status: 409,
      message: "Un produit ou format sélectionné n'est actuellement plus disponible.",
    }
  }
  if (errorMessage.startsWith("INSUFFICIENT_STOCK")) {
    return {
      status: 409,
      message:
        "Stock insuffisant pour l'un des articles sélectionnés. Veuillez ajuster la quantité.",
    }
  }

  return {
    status: 500,
    message:
      "Une erreur est survenue lors de l'enregistrement de la commande. Veuillez réessayer.",
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = getServiceOrderClient()

    // 1. Persistent shared idempotency & rate limiting checks
    const clientIp = getClientIp(request)
    const keyHash = hashClientKey(clientIp)
    const rawIdempotencyKey = request.headers.get("x-idempotency-key")?.trim() || ""
    const scopedIdempotencyHash = IDEMPOTENCY_KEY_REGEX.test(rawIdempotencyKey)
      ? hashScopedIdempotencyKey(keyHash, rawIdempotencyKey)
      : null

    if (scopedIdempotencyHash) {
      const cached = await getPersistentIdempotentResponse(
        supabase,
        scopedIdempotencyHash
      )
      if (cached) {
        return NextResponse.json(cached)
      }
    }

    const rateCheck = await checkPersistentRateLimit(supabase, keyHash)
    if (!rateCheck.allowed) {
      return NextResponse.json(
        {
          error:
            "Trop de tentatives de commande. Veuillez patienter quelques instants avant de réessayer.",
        },
        {
          status: 429,
          headers: { "Retry-After": String(Math.max(1, rateCheck.retryAfterSec)) },
        }
      )
    }

    // 2. Parse JSON safely
    let rawBody: unknown
    try {
      rawBody = await request.json()
    } catch {
      return NextResponse.json(
        { error: "Format de requête invalide." },
        { status: 400 }
      )
    }

    if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
      return NextResponse.json(
        { error: "Données de commande invalides." },
        { status: 400 }
      )
    }

    const body = rawBody as Record<string, unknown>

    // 3. Honeypot anti-spam check
    if (typeof body.website === "string" && body.website.trim().length > 0) {
      return NextResponse.json(
        { error: "Impossible de traiter cette requête." },
        { status: 400 }
      )
    }

    // 4. Validate and sanitize customer inputs (strictly allowlisted fields only)
    const customerName =
      typeof body.customer_name === "string" ? body.customer_name.trim() : ""
    const customerPhone =
      typeof body.customer_phone === "string" ? body.customer_phone.trim() : ""
    const deliveryAddress =
      typeof body.delivery_address === "string" ? body.delivery_address.trim() : ""
    const customerNotes =
      typeof body.customer_notes === "string" && body.customer_notes.trim().length > 0
        ? body.customer_notes.trim()
        : null

    if (customerName.length < 2 || customerName.length > 100) {
      return NextResponse.json(
        { error: "Veuillez renseigner un nom complet valide (2 à 100 caractères)." },
        { status: 400 }
      )
    }

    const phoneDigits = customerPhone.replace(/\D/g, "")
    if (
      customerPhone.length < 7 ||
      customerPhone.length > 25 ||
      !PHONE_ALLOWED_CHARS_REGEX.test(customerPhone) ||
      phoneDigits.length < 7 ||
      phoneDigits.length > 15
    ) {
      return NextResponse.json(
        { error: "Veuillez renseigner un numéro de téléphone valide." },
        { status: 400 }
      )
    }

    if (deliveryAddress.length < 5 || deliveryAddress.length > 300) {
      return NextResponse.json(
        {
          error:
            "Veuillez renseigner une adresse de livraison complète (5 à 300 caractères).",
        },
        { status: 400 }
      )
    }

    if (customerNotes && customerNotes.length > 500) {
      return NextResponse.json(
        { error: "Les instructions de livraison ne doivent pas dépasser 500 caractères." },
        { status: 400 }
      )
    }

    // 5. Validate requested items (only product_id, variant_id, quantity accepted)
    if (!Array.isArray(body.items) || body.items.length === 0) {
      return NextResponse.json(
        { error: "Votre commande ne comporte aucun article." },
        { status: 400 }
      )
    }

    if (body.items.length > MAX_ITEMS_PER_ORDER) {
      return NextResponse.json(
        {
          error: `Une commande ne peut pas dépasser ${MAX_ITEMS_PER_ORDER} lignes d'articles.`,
        },
        { status: 400 }
      )
    }

    const validatedItems: ValidatedOrderItem[] = []
    const quantityByVariant = new Map<string, number>()

    for (const rawEntry of body.items) {
      if (!rawEntry || typeof rawEntry !== "object" || Array.isArray(rawEntry)) {
        return NextResponse.json(
          { error: "Format d'article invalide dans la commande." },
          { status: 400 }
        )
      }

      const item = rawEntry as RawOrderItemInput
      const productId =
        typeof item.product_id === "string" ? item.product_id.trim() : ""
      const variantId =
        typeof item.variant_id === "string" ? item.variant_id.trim() : ""
      const quantity = item.quantity

      if (!UUID_REGEX.test(productId)) {
        return NextResponse.json(
          { error: "Identifiant de produit invalide." },
          { status: 400 }
        )
      }

      if (!UUID_REGEX.test(variantId)) {
        return NextResponse.json(
          { error: "Identifiant de format (variante) invalide." },
          { status: 400 }
        )
      }

      if (
        typeof quantity !== "number" ||
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        quantity > MAX_QUANTITY_PER_ITEM
      ) {
        return NextResponse.json(
          {
            error: `La quantité par article doit être un entier compris entre 1 et ${MAX_QUANTITY_PER_ITEM}.`,
          },
          { status: 400 }
        )
      }

      const combinedQty = (quantityByVariant.get(variantId) ?? 0) + quantity
      if (combinedQty > MAX_QUANTITY_PER_ITEM) {
        return NextResponse.json(
          {
            error: `La quantité totale pour un même format ne peut pas dépasser ${MAX_QUANTITY_PER_ITEM}.`,
          },
          { status: 400 }
        )
      }
      quantityByVariant.set(variantId, combinedQty)

      validatedItems.push({
        product_id: productId,
        variant_id: variantId,
        quantity,
      })
    }

    // 6. Execute atomic DB order creation & stock reservation via service_role RPC
    const { data: orderResult, error: rpcError } = await supabase.rpc(
      "create_secure_order",
      {
        p_customer_name: customerName,
        p_customer_phone: customerPhone,
        p_delivery_address: deliveryAddress,
        p_customer_notes: customerNotes,
        p_items: validatedItems,
      }
    )

    if (rpcError) {
      if (rpcError.code === "P0001") {
        const mapped = mapRpcErrorToResponse(rpcError.message || "")
        return NextResponse.json({ error: mapped.message }, { status: mapped.status })
      }

      console.error("Order RPC failure:", {
        code: rpcError.code || "UNKNOWN",
        hint: rpcError.hint || null,
      })

      return NextResponse.json(
        {
          error:
            "Le service de commande est momentanément indisponible. Veuillez réessayer ou commander via WhatsApp.",
        },
        { status: 500 }
      )
    }

    if (!orderResult || typeof orderResult !== "object") {
      console.error("Order RPC returned unexpected payload")
      return NextResponse.json(
        {
          error:
            "Une erreur est survenue lors de la confirmation de votre commande.",
        },
        { status: 500 }
      )
    }

    const order = orderResult as Record<string, unknown>
    const orderId = String(order.id)

    const responsePayload = {
      success: true,
      order: {
        id: order.id,
        order_number: order.order_number,
        subtotal: order.subtotal,
        discount_total: order.discount_total,
        total_price: order.total_price,
        customer_name: order.customer_name,
        customer_phone: order.customer_phone,
        delivery_address: order.delivery_address,
        created_at: order.created_at,
      },
      itemsCount: order.items_count ?? validatedItems.length,
    }

    if (scopedIdempotencyHash) {
      await savePersistentIdempotentResponse(
        supabase,
        scopedIdempotencyHash,
        orderId,
        responsePayload
      )
    }

    // 7. Attempt immediate Telegram outbox delivery for this order (non-fatal if Telegram is down)
    //    If Telegram succeeds, opportunistically flush up to 2 due pending retries.
    const immediateResult = await processTelegramOutbox(supabase, {
      orderId,
      limit: 1,
    })

    if (immediateResult.sent > 0) {
      await processTelegramOutbox(supabase, {
        limit: 2,
        timeoutMs: 2_500,
      })
    }

    return NextResponse.json(responsePayload)
  } catch (err: any) {
    const code =
      err?.message === "SERVER_SUPABASE_CONFIG_MISSING"
        ? "SERVER_SUPABASE_CONFIG_MISSING"
        : err?.code || "UNEXPECTED_ERROR"
    console.error("Orders API unexpected error:", { code })

    return NextResponse.json(
      {
        error:
          "Une erreur inattendue est survenue lors de l'enregistrement de la commande.",
      },
      { status: 500 }
    )
  }
}
