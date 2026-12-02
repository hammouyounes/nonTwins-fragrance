import type { SupabaseClient } from "@supabase/supabase-js"

export interface OrderNotificationItem {
  product_name: string
  size_ml?: number | null
  quantity: number
}

export interface OrderNotificationData {
  id: string
  order_number: string | null
  customer_name?: string | null
  customer_phone?: string | null
  total_price: number | string
  payment_status?: string
  status: string
  delivery_address?: string | null
  items?: OrderNotificationItem[] | null
}

export interface TelegramSendResult {
  ok: boolean
  skipped?: boolean
  permanent?: boolean
  messageId?: number
  reason?: string
}

export interface ClaimedOutboxNotification {
  outbox_id: string
  order_id: string
  order_number: string | null
  customer_name?: string | null
  customer_phone?: string | null
  total_price: number | string
  payment_status: string
  status: string
  delivery_address?: string | null
  items?: OrderNotificationItem[] | null
  attempts: number
  max_attempts: number
}

export interface OutboxProcessSummary {
  claimed: number
  sent: number
  retried: number
  failed: number
  error?: string
}

interface DeliveryOptions {
  fetchImpl?: typeof fetch
  timeoutMs?: number
}

interface OutboxProcessOptions extends DeliveryOptions {
  orderId?: string | null
  limit?: number
  staleLockSeconds?: number
}

const TELEGRAM_API_BASE = "https://api.telegram.org"
const DEFAULT_TIMEOUT_MS = 4_500

function getTelegramConfig(): { token: string; chatId: string } | null {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim()
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim()

  if (!token || !chatId) {
    return null
  }

  // Validate chat ID format (numeric ID or @channel username)
  if (!/^-?\d+$/.test(chatId) && !/^@[a-zA-Z0-9_]{5,}$/.test(chatId)) {
    return null
  }

  return { token, chatId }
}

export function formatOrderTelegramMessage(order: OrderNotificationData): string {
  const displayOrderId = order.order_number?.trim() || order.id
  const numericTotal = Number(order.total_price)
  const formattedTotal = Number.isFinite(numericTotal)
    ? numericTotal.toFixed(2)
    : String(order.total_price)

  const itemLines = (order.items ?? [])
    .filter(
      (item) =>
        item &&
        typeof item.product_name === "string" &&
        item.product_name.trim().length > 0
    )
    .map((item) => {
      const name = item.product_name.trim()
      const qty =
        Number.isFinite(Number(item.quantity)) && Number(item.quantity) > 0
          ? Number(item.quantity)
          : 1
      const hasSize =
        item.size_ml !== null &&
        item.size_ml !== undefined &&
        Number.isFinite(Number(item.size_ml)) &&
        Number(item.size_ml) > 0
      return hasSize
        ? `• ${name} (${Number(item.size_ml)} ML × ${qty})`
        : `• ${name} × ${qty}`
    })

  const customerName =
    typeof order.customer_name === "string"
      ? order.customer_name.trim()
      : ""

  const customerPhone =
    typeof order.customer_phone === "string"
      ? order.customer_phone.trim()
      : ""

  const deliveryAddress =
    typeof order.delivery_address === "string"
      ? order.delivery_address.trim()
      : ""

  const lines = [
    "🛍️ NEW ORDER RECEIVED!",
    "",
    `Order ID: #${displayOrderId}`,
  ]

  if (customerName.length > 0) {
    lines.push("", `Client: ${customerName}`)
  }

  if (customerPhone.length > 0) {
    lines.push("", `Phone: ${customerPhone}`)
  }

  if (itemLines.length > 0) {
    lines.push("", "Products:", ...itemLines)
  }

  if (deliveryAddress.length > 0) {
    lines.push("", `Delivery Address: ${deliveryAddress}`)
  }

  lines.push(
    "",
    `Total: MAD ${formattedTotal}`,
    "",
    "Please check the admin dashboard."
  )

  return lines.join("\n")
}

/**
 * Performs a single bounded Telegram sendMessage call.
 * Never throws and never logs secrets or customer PII.
 */
export async function sendOrderTelegramMessage(
  order: OrderNotificationData,
  options?: DeliveryOptions
): Promise<TelegramSendResult> {
  try {
    if (!order?.id) {
      return { ok: false, skipped: true, permanent: true, reason: "MISSING_ORDER_ID" }
    }

    if (order.status === "cancelled") {
      return { ok: false, skipped: true, permanent: true, reason: "ORDER_CANCELLED" }
    }

    const config = getTelegramConfig()
    if (!config) {
      // Marked retryable (permanent: false) so adding env vars later allows recovery via outbox
      console.warn("Telegram notification pending: server credentials not configured.")
      return {
        ok: false,
        skipped: true,
        permanent: false,
        reason: "MISSING_TELEGRAM_CONFIG",
      }
    }

    const fetchFn = options?.fetchImpl ?? fetch
    const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS
    const endpoint = `${TELEGRAM_API_BASE}/bot${config.token}/sendMessage`
    const payload = JSON.stringify({
      chat_id: config.chatId,
      text: formatOrderTelegramMessage(order),
      disable_web_page_preview: true,
    })

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)

    try {
      const response = await fetchFn(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
        signal: controller.signal,
      })

      clearTimeout(timer)

      if (response.ok) {
        try {
          const body = (await response.json()) as {
            ok?: boolean
            result?: { message_id?: number }
          }
          if (body.ok === false) {
            return { ok: false, permanent: false, reason: "TELEGRAM_API_REJECTED" }
          }
          return { ok: true, messageId: body.result?.message_id }
        } catch {
          return { ok: true }
        }
      }

      const reason = `HTTP_${response.status}`
      // 401/403/404 are configuration issues (keep retryable up to max_attempts or treat 400 payload errors cleanly)
      // 400 Bad Request is permanent (malformed chat/payload), whereas 429 and 5xx are transient
      const isPermanent = response.status === 400
      return { ok: false, permanent: isPermanent, reason }
    } catch (err: any) {
      clearTimeout(timer)
      const reason = err?.name === "AbortError" ? "TIMEOUT" : "NETWORK_ERROR"
      return { ok: false, permanent: false, reason }
    }
  } catch {
    return { ok: false, permanent: false, reason: "UNEXPECTED_ERROR" }
  }
}

/**
 * Claims eligible Telegram notifications from the persistent Supabase outbox
 * using FOR UPDATE SKIP LOCKED, attempts delivery, and updates status/backoff.
 * Never throws; checkout remains independent of Telegram availability.
 */
export async function processTelegramOutbox(
  supabase: SupabaseClient,
  options?: OutboxProcessOptions
): Promise<OutboxProcessSummary> {
  const summary: OutboxProcessSummary = {
    claimed: 0,
    sent: 0,
    retried: 0,
    failed: 0,
  }

  try {
    const limit = Math.max(1, Math.min(25, Math.floor(options?.limit ?? 10)))
    const staleLockSeconds = Math.max(
      30,
      Math.min(3600, Math.floor(options?.staleLockSeconds ?? 120))
    )

    const { data: claimedRows, error: claimErr } = await supabase.rpc(
      "claim_telegram_notifications",
      {
        p_order_id: options?.orderId ?? null,
        p_limit: limit,
        p_stale_lock_seconds: staleLockSeconds,
      }
    )

    if (claimErr) {
      console.error("Telegram outbox claim error:", {
        code: claimErr.code || "UNKNOWN",
      })
      summary.error = claimErr.code || "CLAIM_FAILED"
      return summary
    }

    const items = Array.isArray(claimedRows)
      ? (claimedRows as ClaimedOutboxNotification[])
      : []

    summary.claimed = items.length

    for (const item of items) {
      const delivery = await sendOrderTelegramMessage(
        {
          id: item.order_id,
          order_number: item.order_number,
          customer_name: item.customer_name,
          customer_phone: item.customer_phone,
          total_price: item.total_price,
          payment_status: item.payment_status,
          status: item.status,
          delivery_address: item.delivery_address,
          items: item.items,
        },
        {
          fetchImpl: options?.fetchImpl,
          timeoutMs: options?.timeoutMs,
        }
      )

      const { data: completion, error: completeErr } = await supabase.rpc(
        "complete_telegram_notification",
        {
          p_outbox_id: item.outbox_id,
          p_success: delivery.ok,
          p_message_id: delivery.messageId ?? null,
          p_error: delivery.reason ?? null,
          p_permanent: Boolean(delivery.permanent),
        }
      )

      if (completeErr) {
        console.error("Telegram outbox completion error:", {
          outboxId: item.outbox_id,
          orderId: item.order_id,
          code: completeErr.code || "UNKNOWN",
        })
        continue
      }

      const finalStatus = (completion as { status?: string } | null)?.status
      if (delivery.ok || finalStatus === "sent") {
        summary.sent += 1
      } else if (finalStatus === "failed") {
        summary.failed += 1
        console.error("Telegram outbox delivery failed permanently:", {
          outboxId: item.outbox_id,
          orderId: item.order_id,
          orderNumber: item.order_number,
          reason: delivery.reason || "UNKNOWN",
        })
      } else {
        summary.retried += 1
        console.warn("Telegram outbox delivery scheduled for retry:", {
          outboxId: item.outbox_id,
          orderId: item.order_id,
          orderNumber: item.order_number,
          attempts: item.attempts,
          reason: delivery.reason || "UNKNOWN",
        })
      }
    }

    return summary
  } catch {
    console.error("Telegram outbox worker unexpected failure")
    summary.error = "UNEXPECTED_ERROR"
    return summary
  }
}
