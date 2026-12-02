import { NextRequest, NextResponse } from "next/server"
import { verifyAdminAuth } from "@/lib/supabase/admin-auth"
import { createServiceRoleClient } from "@/lib/supabase/service"

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const PHONE_ALLOWED_CHARS_REGEX = /^\+?[0-9\s().-]+$/
const ALLOWED_STATUSES = new Set([
  "new",
  "confirmed",
  "preparing",
  "shipped",
  "delivered",
  "cancelled",
])
const ALLOWED_PAYMENT_STATUSES = new Set(["unpaid", "paid", "refunded"])

interface RawOrderItem {
  product_id?: unknown
  variant_id?: unknown
  quantity?: unknown
}

export async function POST(request: NextRequest) {
  try {
    const auth = await verifyAdminAuth()
    if (!auth.isAuthenticated || !auth.isAdmin) {
      return NextResponse.json(
        { error: "Accès refusé. Authentification administrateur requise." },
        { status: 403 }
      )
    }

    let body: Record<string, unknown>
    try {
      body = (await request.json()) as Record<string, unknown>
    } catch {
      return NextResponse.json(
        { error: "Corps de requête JSON invalide." },
        { status: 400 }
      )
    }

    const customerName =
      typeof body.customer_name === "string" ? body.customer_name.trim() : ""
    const customerPhone =
      typeof body.customer_phone === "string" ? body.customer_phone.trim() : ""
    const deliveryAddress =
      typeof body.delivery_address === "string"
        ? body.delivery_address.trim()
        : ""
    const status =
      typeof body.status === "string" && ALLOWED_STATUSES.has(body.status)
        ? body.status
        : "confirmed"
    const paymentStatus =
      typeof body.payment_status === "string" &&
      ALLOWED_PAYMENT_STATUSES.has(body.payment_status)
        ? body.payment_status
        : "unpaid"
    const rawDiscount = Number(body.discount_total ?? 0)
    const discountTotal =
      Number.isFinite(rawDiscount) && rawDiscount >= 0
        ? Math.round(rawDiscount * 100) / 100
        : 0

    if (customerName.length < 2 || customerName.length > 100) {
      return NextResponse.json(
        { error: "Le nom du client doit contenir entre 2 et 100 caractères." },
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
        { error: "Veuillez saisir un numéro de téléphone valide." },
        { status: 400 }
      )
    }

    if (deliveryAddress.length < 3 || deliveryAddress.length > 300) {
      return NextResponse.json(
        { error: "L'adresse de livraison doit contenir entre 3 et 300 caractères." },
        { status: 400 }
      )
    }

    if (!Array.isArray(body.items) || body.items.length === 0) {
      return NextResponse.json(
        { error: "Veuillez ajouter au moins un article à la commande." },
        { status: 400 }
      )
    }

    if (body.items.length > 20) {
      return NextResponse.json(
        { error: "Une commande ne peut pas dépasser 20 lignes d'articles." },
        { status: 400 }
      )
    }

    const requestedItems: {
      product_id: string
      variant_id: string
      quantity: number
    }[] = []

    for (const rawItem of body.items as RawOrderItem[]) {
      const productId =
        typeof rawItem?.product_id === "string" ? rawItem.product_id.trim() : ""
      const variantId =
        typeof rawItem?.variant_id === "string" ? rawItem.variant_id.trim() : ""
      const quantity = Number(rawItem?.quantity)

      if (
        !UUID_REGEX.test(productId) ||
        !UUID_REGEX.test(variantId) ||
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        quantity > 20
      ) {
        return NextResponse.json(
          { error: "Article ou quantité invalide (1 à 20)." },
          { status: 400 }
        )
      }

      requestedItems.push({ product_id: productId, variant_id: variantId, quantity })
    }

    const supabase = createServiceRoleClient()

    const variantIds = Array.from(new Set(requestedItems.map((i) => i.variant_id)))
    const { data: variants, error: variantsErr } = await supabase
      .from("product_variants")
      .select(
        `
        id,
        product_id,
        size_ml,
        price,
        stock_quantity,
        products (
          id,
          name,
          brand
        )
      `
      )
      .in("id", variantIds)

    if (variantsErr || !variants) {
      return NextResponse.json(
        { error: "Impossible de vérifier les produits sélectionnés." },
        { status: 500 }
      )
    }

    const variantMap = new Map(variants.map((v: any) => [v.id, v]))

    let subtotal = 0
    const orderItemsToInsert: {
      product_id: string
      product_variant_id: string
      product_name: string
      brand: string | null
      size_ml: number
      quantity: number
      unit_price: number
      subtotal: number
      is_free: boolean
    }[] = []

    const stockDeductions = new Map<string, number>()

    for (const reqItem of requestedItems) {
      const variant = variantMap.get(reqItem.variant_id) as any
      if (!variant || variant.product_id !== reqItem.product_id || !variant.products) {
        return NextResponse.json(
          { error: "Un produit ou format sélectionné est introuvable." },
          { status: 400 }
        )
      }

      const unitPrice = Math.round(Number(variant.price) * 100) / 100
      if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
        return NextResponse.json(
          { error: "Prix invalide pour l'un des formats sélectionnés." },
          { status: 400 }
        )
      }

      const lineSubtotal = Math.round(unitPrice * reqItem.quantity * 100) / 100
      subtotal = Math.round((subtotal + lineSubtotal) * 100) / 100

      orderItemsToInsert.push({
        product_id: reqItem.product_id,
        product_variant_id: reqItem.variant_id,
        product_name: variant.products.name,
        brand: variant.products.brand || null,
        size_ml: Number(variant.size_ml),
        quantity: reqItem.quantity,
        unit_price: unitPrice,
        subtotal: lineSubtotal,
        is_free: false,
      })

      stockDeductions.set(
        reqItem.variant_id,
        (stockDeductions.get(reqItem.variant_id) || 0) + reqItem.quantity
      )
    }

    const appliedDiscount = Math.min(discountTotal, subtotal)
    const totalPrice = Math.round(Math.max(0, subtotal - appliedDiscount) * 100) / 100

    const { data: createdOrder, error: orderErr } = await supabase
      .from("orders")
      .insert({
        customer_name: customerName,
        customer_phone: customerPhone,
        delivery_address: deliveryAddress,
        subtotal,
        discount_total: appliedDiscount,
        total_price: totalPrice,
        status,
        payment_status: paymentStatus,
      })
      .select("*")
      .single()

    if (orderErr || !createdOrder) {
      return NextResponse.json(
        { error: orderErr?.message || "Erreur lors de la création de la commande." },
        { status: 500 }
      )
    }

    const { data: insertedItems, error: itemsErr } = await supabase
      .from("order_items")
      .insert(
        orderItemsToInsert.map((item) => ({
          ...item,
          order_id: createdOrder.id,
        }))
      )
      .select("*")

    if (itemsErr) {
      await supabase.from("orders").delete().eq("id", createdOrder.id)
      return NextResponse.json(
        { error: "Erreur lors de l'enregistrement des articles de la commande." },
        { status: 500 }
      )
    }

    // Best-effort stock deduction for offline sales (clamped at 0 so offline recording isn't blocked)
    for (const [variantId, qty] of stockDeductions.entries()) {
      const variant = variantMap.get(variantId) as any
      if (variant && typeof variant.stock_quantity === "number") {
        const nextStock = Math.max(0, variant.stock_quantity - qty)
        await supabase
          .from("product_variants")
          .update({
            stock_quantity: nextStock,
            ...(nextStock === 0 ? { is_available: false } : {}),
          })
          .eq("id", variantId)
      }
    }

    return NextResponse.json(
      {
        success: true,
        order: {
          ...createdOrder,
          order_items: insertedItems || [],
        },
      },
      { status: 201 }
    )
  } catch (err: any) {
    console.error("Admin create order error:", err?.message || "UNKNOWN")
    return NextResponse.json(
      { error: "Erreur serveur lors de la création de la commande." },
      { status: 500 }
    )
  }
}
