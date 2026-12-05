"use client"
import Image from "next/image"
import Link from "next/link"
import { useEffect, useState } from "react"
import { ArrowLeft, Check, Minus, Plus, ShoppingBag, AlertCircle } from "lucide-react"
import type { Product } from "@/lib/products"
import { formatPrice } from "@/lib/products"
import { useCart } from "@/lib/cart-context"
import { OrderForm } from "@/components/order-form"
import { DirectOrderModal } from "@/components/direct-order-modal"

export function ProductDetail({ product }: { product: Product }) {
  const isAnyAvailable = product.sizes.some((s) => s.available)
  const firstAvailable = product.sizes.find((s) => s.available)
  const [size, setSize] = useState<string>(
    firstAvailable?.size || product.sizes[0]?.size || "10 ML"
  )
  const [quantity, setQuantity] = useState(1)
  const [added, setAdded] = useState(false)
  const [directOrderOpen, setDirectOrderOpen] = useState(false)
  const [backHref, setBackHref] = useState("/parfums")
  const { add } = useCart()

  useEffect(() => {
    if (typeof window === "undefined") return
    const saved = sessionStorage.getItem("nontwins_catalog_back_url")
    if (saved && saved.startsWith("/parfums")) {
      setBackHref(saved)
    }
  }, [])

  const option =
    product.sizes.find((s) => s.size === size) ||
    product.sizes[0] || {
      size: "10 ML",
      price: 0,
      available: false,
    }

  return (
    <main className="detail-page">
      <Link href={backHref} className="back-link">
        <ArrowLeft size={15} /> Retour aux parfums
      </Link>
      <div className="detail-grid">
        <div className="detail-photo relative">
          <Image
            src={product.image}
            alt={`Flacon décant ${product.name}`}
            fill
            priority
            sizes="(max-width: 760px) 100vw, 50vw"
            className={!isAnyAvailable ? "opacity-85 grayscale-[20%]" : ""}
          />
          <span className="photo-caption">
            LA COLLECTION NONTWINS · {product.category.toUpperCase()}
          </span>
          {!isAnyAvailable && (
            <span className="absolute top-4 left-4 px-3 py-1.5 rounded-full bg-[#fef2f2]/95 border border-[#fecaca] text-[#991b1b] text-xs font-semibold tracking-wide shadow-xs">
              Rupture de stock
            </span>
          )}
        </div>
        <div className="detail-info">
          <span className="eyebrow">{product.brand}</span>
          <h1>{product.name}</h1>

          {/* Out of stock banner if entire perfume is unavailable */}
          {!isAnyAvailable && (
            <div className="p-3.5 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] text-xs flex items-center gap-2 mb-2 font-medium">
              <AlertCircle size={15} className="shrink-0 text-[#dc2626]" />
              <span>Ce parfum est actuellement en rupture de stock.</span>
            </div>
          )}

          <p className="detail-description">{product.description}</p>
          {product.packItems && product.packItems.length > 0 && (
            <div className="mt-4 p-4 rounded-xl bg-[#faf9f7] border border-[#eae7e1] space-y-2">
              <span className="text-[11px] uppercase tracking-[0.14em] font-semibold text-[#8c806f] block">
                Inclus dans ce pack
              </span>
              <ul className="space-y-1.5 text-xs text-[#171716]">
                {product.packItems.map((pi, idx) => (
                  <li key={`${pi.productId}-${idx}`} className="flex items-center justify-between gap-2">
                    <span>
                      • <strong>{pi.productName}</strong>
                      {pi.brand ? <span className="text-[#777672]"> ({pi.brand})</span> : null}
                    </span>
                    <span className="text-[#706e68] font-medium shrink-0">
                      {pi.sizeMl} ML × {pi.quantity}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="detail-divider" />
          {!(product.productType === "pack" || product.category === "Packs") && (
            <>
              <div className="detail-label">
                <span>Choisissez votre format</span>
                <span className="detail-help">Décant authentique</span>
              </div>
              <div className="size-options">
                {product.sizes.map((item) => (
                  <button
                    key={item.size}
                    disabled={!item.available}
                    onClick={() => setSize(item.size)}
                    className={`size-option ${size === item.size ? "selected" : ""} ${
                      !item.available ? "unavailable" : ""
                    }`}
                    aria-pressed={size === item.size}
                  >
                    <span>{item.size}</span>
                    <strong>{formatPrice(item.price)}</strong>
                    {!item.available && <small>Épuisé</small>}
                  </button>
                ))}
              </div>
            </>
          )}
          <div className="purchase-row">
            <div className="quantity-control" aria-label="Quantité">
              <button
                onClick={() => setQuantity(Math.max(1, quantity - 1))}
                aria-label="Réduire la quantité"
                disabled={!option.available}
              >
                <Minus size={15} />
              </button>
              <span aria-live="polite">{quantity}</span>
              <button
                onClick={() => setQuantity(quantity + 1)}
                aria-label="Augmenter la quantité"
                disabled={!option.available}
              >
                <Plus size={15} />
              </button>
            </div>
            <span className="detail-total">
              {formatPrice(option.price * quantity)}
            </span>
          </div>
          {option.available ? (
            <>
              {/* Button 1: Commander maintenant (Direct order into DB) */}
              <button
                type="button"
                onClick={() => setDirectOrderOpen(true)}
                className="button button-dark full-width font-medium tracking-wide flex items-center justify-center gap-2 cursor-pointer shadow-sm hover:shadow transition-all mb-2"
              >
                <ShoppingBag size={15} className="text-[#dfcaa7]" />
                <span className="text-white">Commander maintenant</span>
              </button>

              {/* Button 2: Commander via WhatsApp */}
              <OrderForm
                items={[{ product, size, quantity }]}
                buttonLabel="Commander via WhatsApp"
              />
            </>
          ) : (
            <button
              className="button button-whatsapp full-width button-disabled opacity-60 cursor-not-allowed"
              disabled
            >
              Rupture de stock
            </button>
          )}
          <button
            className="button button-outline full-width disabled:opacity-50 disabled:cursor-not-allowed"
            disabled={!option.available}
            onClick={() => {
              add(product, size, quantity)
              setAdded(true)
              window.setTimeout(() => setAdded(false), 1800)
            }}
          >
            {added ? (
              <>
                <Check size={16} /> Ajouté au panier
              </>
            ) : (
              <>
                <ShoppingBag size={16} /> {option.available ? "Ajouter au panier" : "Produit indisponible"}
              </>
            )}
          </button>
          <div className="detail-assurances">
            <span>✓ Parfum authentique</span>
            <span>✓ Préparé avec soin</span>
            <span>✓ Paiement à la livraison</span>
          </div>
          {product.notes && (
            <div className="notes-block">
              <span className="eyebrow">Pyramide olfactive</span>
              {([
                ["Notes de tête", product.notes.top],
                ["Notes de cœur", product.notes.heart],
                ["Notes de fond", product.notes.base],
              ] as const)
                .filter(([_, value]) => Boolean(value))
                .map(([label, value]) => (
                  <div className="note-row" key={label}>
                    <span>{label}</span>
                    <strong>{value}</strong>
                  </div>
                ))}
            </div>
          )}
        </div>
      </div>

      <DirectOrderModal
        isOpen={directOrderOpen}
        onClose={() => setDirectOrderOpen(false)}
        items={[{ product, size, quantity }]}
      />
    </main>
  )
}
