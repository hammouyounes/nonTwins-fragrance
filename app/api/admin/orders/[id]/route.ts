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

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await verifyAdminAuth()
    if (!auth.isAuthenticated || !auth.isAdmin) {
      return NextResponse.json(
        { error: "Accès refusé. Authentification administrateur requise." },
        { status: 403 }
      )
    }

    const { id } = await context.params
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json({ error: "Identifiant de commande invalide." }, { status: 400 })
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
    const status = typeof body.status === "string" ? body.status.trim() : ""
    const paymentStatus =
      typeof body.payment_status === "string" ? body.payment_status.trim() : ""
    const totalPrice = Number(body.total_price)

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

    if (!ALLOWED_STATUSES.has(status)) {
      return NextResponse.json({ error: "Statut de commande invalide." }, { status: 400 })
    }

    if (!ALLOWED_PAYMENT_STATUSES.has(paymentStatus)) {
      return NextResponse.json({ error: "Statut de paiement invalide." }, { status: 400 })
    }

    if (!Number.isFinite(totalPrice) || totalPrice < 0) {
      return NextResponse.json({ error: "Montant total invalide." }, { status: 400 })
    }

    const supabase = createServiceRoleClient()
    const roundedTotal = Math.round(totalPrice * 100) / 100

    let newSubtotal: number | null = null

    if (body.items !== undefined) {
      if (!Array.isArray(body.items) || body.items.length === 0) {
        return NextResponse.json(
          { error: "La commande doit contenir au moins un article." },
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

      let computedSubtotal = 0
      const orderItemsToInsert: {
        order_id: string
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
        computedSubtotal = Math.round((computedSubtotal + lineSubtotal) * 100) / 100

        orderItemsToInsert.push({
          order_id: id,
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
      }

      const { error: deleteItemsErr } = await supabase
        .from("order_items")
        .delete()
        .eq("order_id", id)

      if (deleteItemsErr) {
        return NextResponse.json(
          { error: "Impossible de mettre à jour les articles de la commande." },
          { status: 500 }
        )
      }

      const { error: insertItemsErr } = await supabase
        .from("order_items")
        .insert(orderItemsToInsert)

      if (insertItemsErr) {
        return NextResponse.json(
          { error: "Impossible d'enregistrer les nouveaux articles." },
          { status: 500 }
        )
      }

      newSubtotal = computedSubtotal
    }

    const updatePayload: Record<string, unknown> = {
      customer_name: customerName,
      customer_phone: customerPhone,
      delivery_address: deliveryAddress,
      status,
      payment_status: paymentStatus,
      total_price: roundedTotal,
      updated_at: new Date().toISOString(),
    }

    if (newSubtotal !== null) {
      updatePayload.subtotal = newSubtotal
      updatePayload.discount_total =
        newSubtotal > roundedTotal
          ? Math.round((newSubtotal - roundedTotal) * 100) / 100
          : 0
    }

    const { data: updatedOrder, error: updateErr } = await supabase
      .from("orders")
      .update(updatePayload)
      .eq("id", id)
      .select(
        `
        *,
        order_items (
          id,
          order_id,
          product_id,
          product_variant_id,
          product_name,
          brand,
          size_ml,
          quantity,
          unit_price,
          subtotal
        )
      `
      )
      .single()

    if (updateErr || !updatedOrder) {
      return NextResponse.json(
        { error: updateErr?.message || "Impossible de mettre à jour la commande." },
        { status: 500 }
      )
    }

    return NextResponse.json({ success: true, order: updatedOrder })
  } catch (err: any) {
    console.error("Admin update order error:", err?.message || "UNKNOWN")
    return NextResponse.json(
      { error: "Erreur serveur lors de la modification de la commande." },
      { status: 500 }
    )
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await verifyAdminAuth()
    if (!auth.isAuthenticated || !auth.isAdmin) {
      return NextResponse.json(
        { error: "Accès refusé. Authentification administrateur requise." },
        { status: 403 }
      )
    }

    const { id } = await context.params
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json({ error: "Identifiant de commande invalide." }, { status: 400 })
    }

    const supabase = createServiceRoleClient()

    // Clean up outbox records if present (ignore if table doesn't exist yet)
    await supabase.from("notification_outbox").delete().eq("order_id", id)

    const { error: itemsErr } = await supabase
      .from("order_items")
      .delete()
      .eq("order_id", id)

    if (itemsErr) {
      return NextResponse.json(
        { error: "Impossible de supprimer les articles de la commande." },
        { status: 500 }
      )
    }

    const { error: orderErr } = await supabase.from("orders").delete().eq("id", id)

    if (orderErr) {
      return NextResponse.json(
        { error: orderErr.message || "Impossible de supprimer la commande." },
        { status: 500 }
      )
    }

    return NextResponse.json({ success: true })
  } catch (err: any) {
    console.error("Admin delete order error:", err?.message || "UNKNOWN")
    return NextResponse.json(
      { error: "Erreur serveur lors de la suppression de la commande." },
      { status: 500 }
    )
  }
}
