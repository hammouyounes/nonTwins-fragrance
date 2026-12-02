"use client"

import { useRef, useState } from "react"
import Image from "next/image"
import {
  X,
  ShoppingBag,
  CheckCircle2,
  Truck,
  ShieldCheck,
  Loader2,
  AlertCircle,
  MessageCircle,
} from "lucide-react"
import type { Product } from "@/lib/products"
import { formatPrice } from "@/lib/products"
import { WHATSAPP_PHONE } from "@/lib/config"

export interface DirectOrderItem {
  product: Product
  size: string
  quantity: number
}

interface DirectOrderModalProps {
  isOpen: boolean
  onClose: () => void
  items: DirectOrderItem[]
  onSuccess?: (order: any) => void
}

export function DirectOrderModal({
  isOpen,
  onClose,
  items,
  onSuccess,
}: DirectOrderModalProps) {
  const [name, setName] = useState("")
  const [phone, setPhone] = useState("")
  const [address, setAddress] = useState("")
  const [notes, setNotes] = useState("")
  const [website, setWebsite] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [completedOrder, setCompletedOrder] = useState<any | null>(null)
  const idempotencyKeyRef = useRef<string | null>(null)

  if (!isOpen) return null

  // Calculate UI preview total (authoritative pricing is always computed on the server)
  const totalAmount = items.reduce((sum, item) => {
    const unitPrice =
      item.product.sizes.find((s) => s.size === item.size)?.price ?? 0
    return sum + unitPrice * item.quantity
  }, 0)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (name.trim().length < 2) {
      setError("Veuillez renseigner votre nom complet.")
      return
    }

    const digitsOnly = phone.replace(/\D/g, "")
    if (digitsOnly.length < 7 || digitsOnly.length > 15) {
      setError("Veuillez saisir un numéro de téléphone valide pour la livraison.")
      return
    }

    if (address.trim().length < 5) {
      setError("Veuillez renseigner votre ville et adresse de livraison complète.")
      return
    }

    const payloadItems = items.map((item) => {
      const matchedSize = item.product.sizes.find((s) => s.size === item.size)
      return {
        product_id: item.product.id,
        variant_id: matchedSize?.variantId || "",
        quantity: item.quantity,
      }
    })

    if (payloadItems.some((item) => !item.variant_id)) {
      setError(
        "Certains articles du panier doivent être actualisés. Veuillez les retirer puis les rajouter au panier."
      )
      return
    }

    setSubmitting(true)

    try {
      if (!idempotencyKeyRef.current) {
        idempotencyKeyRef.current =
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
      }

      const response = await fetch("/api/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Idempotency-Key": idempotencyKeyRef.current,
        },
        body: JSON.stringify({
          customer_name: name.trim(),
          customer_phone: phone.trim(),
          delivery_address: address.trim(),
          customer_notes: notes.trim() || null,
          website,
          items: payloadItems,
        }),
      })

      const rawText = await response.text()
      let data: any = {}
      try {
        data = rawText ? JSON.parse(rawText) : {}
      } catch {
        throw new Error("Erreur serveur lors de l'enregistrement de la commande.")
      }

      if (!response.ok || !data.success) {
        idempotencyKeyRef.current = null
        throw new Error(data.error || "Une erreur est survenue lors de la commande.")
      }

      setCompletedOrder(data.order)
      idempotencyKeyRef.current = null
      if (onSuccess) {
        onSuccess(data.order)
      }
    } catch (err: any) {
      setError(err?.message || "Impossible d'enregistrer la commande. Veuillez réessayer.")
    } finally {
      setSubmitting(false)
    }
  }

  const handleResetAndClose = () => {
    setName("")
    setPhone("")
    setAddress("")
    setNotes("")
    setWebsite("")
    setError(null)
    setCompletedOrder(null)
    idempotencyKeyRef.current = null
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl max-w-lg w-full border border-[#eae7e1] shadow-2xl overflow-hidden my-8 animate-in zoom-in-95 duration-200 font-sans">
        {/* Header */}
        <div className="px-6 pt-6 pb-4 border-b border-[#f2f0eb] flex items-start justify-between">
          <div>
            <span className="text-[10px] uppercase font-semibold tracking-[0.2em] text-[#a78e6e]">
              Commande Directe
            </span>
            <h2 className="font-serif text-xl sm:text-2xl font-normal text-[#171716] mt-0.5">
              {completedOrder ? "Commande Enregistrée" : "Finaliser votre commande"}
            </h2>
            {!completedOrder && (
              <p className="text-xs text-[#777672] mt-0.5">
                Paiement en espèces à la livraison partout au Maroc.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={handleResetAndClose}
            className="p-1.5 rounded-lg text-[#8c8982] hover:text-[#171716] hover:bg-[#f5f4f0] transition-colors cursor-pointer"
            aria-label="Fermer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Body */}
        {completedOrder ? (
          /* SUCCESS SCREEN */
          <div className="p-6 sm:p-8 space-y-6 text-center">
            <div className="w-16 h-16 rounded-full bg-[#ecfdf5] border border-[#a7f3d0] text-[#059669] flex items-center justify-center mx-auto shadow-sm">
              <CheckCircle2 size={32} />
            </div>

            <div className="space-y-2">
              <div className="inline-block px-3 py-1 rounded-full bg-[#faf8f5] border border-[#dfddd7] text-xs font-mono font-medium text-[#171716]">
                N° de commande : <strong className="text-[#a78e6e]">{completedOrder.order_number}</strong>
              </div>
              <h3 className="font-serif text-2xl text-[#171716]">
                Merci, {completedOrder.customer_name} !
              </h3>
              <p className="text-xs text-[#706e68] leading-relaxed max-w-md mx-auto">
                Votre commande a été enregistrée avec succès dans notre base de données.
                Notre équipe va la préparer et vous appellera au{" "}
                <strong className="text-[#171716]">{completedOrder.customer_phone}</strong>{" "}
                pour confirmer le créneau de livraison à{" "}
                <strong className="text-[#171716]">{completedOrder.delivery_address}</strong>.
              </p>
            </div>

            {/* Total recap box */}
            <div className="bg-[#faf9f7] rounded-xl border border-[#eae7e1] p-4 text-xs space-y-2 max-w-sm mx-auto text-left">
              <div className="flex justify-between text-[#706e68]">
                <span>Total à régler à la livraison :</span>
                <strong className="text-sm font-serif text-[#171716]">
                  {formatPrice(completedOrder.total_price)}
                </strong>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-[#059669] pt-1 border-t border-[#eae7e1]">
                <ShieldCheck size={14} />
                <span>Paiement en espèces à la réception de votre colis</span>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <a
                href={`https://wa.me/${WHATSAPP_PHONE}?text=${encodeURIComponent(
                  `Bonjour nonTwins !\nJe viens de passer la commande directe N° ${completedOrder.order_number} (${completedOrder.customer_name} - ${completedOrder.total_price} DH).\nMerci de me tenir informé de l'expédition.`
                )}`}
                target="_blank"
                rel="noreferrer"
                className="w-full sm:w-auto px-4 py-2.5 rounded-lg bg-[#242b23] hover:bg-[#343e32] text-white text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <MessageCircle size={15} />
                <span>Suivre sur WhatsApp</span>
              </a>

              <button
                type="button"
                onClick={handleResetAndClose}
                className="w-full sm:w-auto px-5 py-2.5 rounded-lg bg-[#171716] hover:bg-[#2b2a27] text-white text-xs font-medium transition-colors cursor-pointer"
              >
                Continuer mes achats
              </button>
            </div>
          </div>
        ) : (
          /* ORDER FORM */
          <form onSubmit={handleSubmit} className="p-6 space-y-5">
            {/* Honeypot anti-spam field (hidden from human visitors) */}
            <div className="hidden" aria-hidden="true">
              <label htmlFor="order-website">Ne pas remplir ce champ</label>
              <input
                id="order-website"
                name="website"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
              />
            </div>

            {/* Error Message */}
            {error && (
              <div className="p-3 bg-[#fef2f2] border border-[#fecaca] rounded-lg text-xs text-[#991b1b] flex items-center gap-2">
                <AlertCircle size={15} className="shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Order Items Preview */}
            <div className="bg-[#faf9f7] rounded-xl border border-[#eae7e1] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-wider font-semibold text-[#8c8982]">
                <span>Articles ({items.length})</span>
                <span>Sous-total</span>
              </div>

              <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                {items.map((item, idx) => {
                  const unitPrice =
                    item.product.sizes.find((s) => s.size === item.size)?.price ?? 0
                  return (
                    <div
                      key={`${item.product.id}-${item.size}-${idx}`}
                      className="flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {item.product.image && (
                          <div className="w-10 h-10 rounded-md overflow-hidden bg-white border border-[#eae7e1] relative shrink-0">
                            <Image
                              src={item.product.image}
                              alt={item.product.name}
                              fill
                              className="object-cover"
                            />
                          </div>
                        )}
                        <div className="truncate">
                          <p className="font-medium text-[#171716] truncate">
                            {item.product.name}
                          </p>
                          <p className="text-[11px] text-[#706e68]">
                            {item.product.brand} · {item.size} × {item.quantity}
                          </p>
                        </div>
                      </div>
                      <span className="font-medium text-[#171716] shrink-0">
                        {formatPrice(unitPrice * item.quantity)}
                      </span>
                    </div>
                  )
                })}
              </div>

              <div className="pt-2 border-t border-[#eae7e1] flex items-center justify-between text-xs font-semibold text-[#171716]">
                <span>Total de la commande</span>
                <span className="font-serif text-base text-[#171716]">
                  {formatPrice(totalAmount)}
                </span>
              </div>
            </div>

            {/* Input fields */}
            <div className="space-y-3.5">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#403e39]">
                  Nom et prénom <span className="text-[#b91c1c]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex: Sarah Bennani"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#dfddd7] bg-white text-xs text-[#171716] placeholder:text-[#a8a59d] focus:outline-none focus:border-[#171716] focus:ring-1 focus:ring-[#171716] transition-all"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#403e39]">
                  Numéro de téléphone <span className="text-[#b91c1c]">*</span>
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Ex: 06 12 34 56 78 ou +212 6..."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#dfddd7] bg-white text-xs text-[#171716] placeholder:text-[#a8a59d] focus:outline-none focus:border-[#171716] focus:ring-1 focus:ring-[#171716] transition-all"
                />
                <span className="text-[10px] text-[#8c8982]">
                  Notre livreur vous appellera sur ce numéro avant son passage.
                </span>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#403e39]">
                  Ville et adresse de livraison <span className="text-[#b91c1c]">*</span>
                </label>
                <textarea
                  required
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Ex: Casablanca, Quartier Gauthier, Rue Ahmed El Mokri, Résidence Les Fleurs, Appt 12"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#dfddd7] bg-white text-xs text-[#171716] placeholder:text-[#a8a59d] focus:outline-none focus:border-[#171716] focus:ring-1 focus:ring-[#171716] transition-all resize-none"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#403e39]">
                  Instructions particulières{" "}
                  <span className="text-[#8c8982] text-[10px] font-normal">(Optionnel)</span>
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex: Livrer de préférence l'après-midi, sonner à l'interphone 3B..."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#dfddd7] bg-white text-xs text-[#171716] placeholder:text-[#a8a59d] focus:outline-none focus:border-[#171716] focus:ring-1 focus:ring-[#171716] transition-all"
                />
              </div>
            </div>

            {/* Reassurances */}
            <div className="grid grid-cols-2 gap-2.5 pt-1 text-[11px] text-[#706e68]">
              <div className="flex items-center gap-1.5 p-2 rounded-lg bg-[#faf9f7] border border-[#f0ede6]">
                <Truck size={14} className="text-[#a78e6e] shrink-0" />
                <span>Livraison partout au Maroc</span>
              </div>
              <div className="flex items-center gap-1.5 p-2 rounded-lg bg-[#faf9f7] border border-[#f0ede6]">
                <ShieldCheck size={14} className="text-[#059669] shrink-0" />
                <span>Paiement à la livraison</span>
              </div>
            </div>

            {/* Submit Button */}
            <div className="pt-2 border-t border-[#f2f0eb]">
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3.5 px-4 rounded-xl bg-[#171716] hover:bg-[#2b2a27] text-white text-xs font-medium tracking-wide flex items-center justify-center gap-2 transition-all shadow-md hover:shadow-lg disabled:opacity-50 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 size={16} className="animate-spin text-[#dfcaa7]" />
                    <span className="text-white">Validation de votre commande...</span>
                  </>
                ) : (
                  <>
                    <ShoppingBag size={16} className="text-[#dfcaa7]" />
                    <span className="text-white">
                      Confirmer la commande · {formatPrice(totalAmount)}
                    </span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
