"use client"

import { useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { ArrowLeft, Minus, Plus, Trash2, ShoppingBag } from "lucide-react"
import { formatPrice } from "@/lib/products"
import { useCart } from "@/lib/cart-context"
import { OrderForm } from "@/components/order-form"
import { DirectOrderModal } from "@/components/direct-order-modal"

export default function CartPage() {
  const { items, subtotal, update, remove, clear } = useCart()
  const [directOrderOpen, setDirectOrderOpen] = useState(false)

  return (
    <main className="cart-page">
      <Link href="/parfums" className="back-link">
        <ArrowLeft size={15} /> Continuer mes découvertes
      </Link>

      <div className="cart-heading">
        <span className="eyebrow">Votre sélection</span>
        <h1>
          Le panier<span className="wordmark-dot">.</span>
        </h1>
      </div>

      {items.length === 0 ? (
        <div className="cart-empty">
          <span className="empty-orbit">n.</span>
          <h2>Votre panier est encore vide.</h2>
          <p>Votre prochaine signature n&apos;attend que vous.</p>
          <Link className="button button-dark" href="/parfums">
            Découvrir nos parfums <ArrowLeft className="arrow-forward" size={15} />
          </Link>
        </div>
      ) : (
        <div className="cart-layout">
          {/* Cart Lines */}
          <section className="cart-lines" aria-label="Articles du panier">
            {items.map((item) => {
              const unit =
                item.product.sizes.find((s) => s.size === item.size)?.price ?? 0
              return (
                <article
                  className="cart-item"
                  key={`${item.product.id}-${item.size}`}
                >
                  <Link
                    className="cart-item-image"
                    href={`/parfums/${item.product.slug}`}
                  >
                    <Image
                      src={item.product.image}
                      alt={`Décant ${item.product.name}`}
                      fill
                      sizes="130px"
                    />
                  </Link>

                  <div className="cart-item-info">
                    <span className="product-brand">{item.product.brand}</span>
                    <Link
                      className="cart-item-name"
                      href={`/parfums/${item.product.slug}`}
                    >
                      {item.product.name}
                    </Link>
                    <span className="cart-size">Format · {item.size}</span>
                    <div className="cart-quantity">
                      <button
                        onClick={() =>
                          update(item.product.slug, item.size, item.quantity - 1)
                        }
                        aria-label={`Réduire ${item.product.name}`}
                        className="cursor-pointer"
                      >
                        <Minus size={13} />
                      </button>
                      <span>{item.quantity}</span>
                      <button
                        onClick={() =>
                          update(item.product.slug, item.size, item.quantity + 1)
                        }
                        aria-label={`Augmenter ${item.product.name}`}
                        className="cursor-pointer"
                      >
                        <Plus size={13} />
                      </button>
                    </div>
                  </div>

                  <div className="cart-price">
                    <strong>{formatPrice(unit * item.quantity)}</strong>
                    <span>{formatPrice(unit)} / pièce</span>
                    <button
                      className="remove-button cursor-pointer"
                      onClick={() => remove(item.product.slug, item.size)}
                      aria-label={`Retirer ${item.product.name} ${item.size} du panier`}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </article>
              )
            })}
          </section>

          {/* Cart Summary */}
          <aside className="cart-summary">
            <span className="eyebrow">Récapitulatif</span>
            <div className="summary-line">
              <span>Sous-total</span>
              <strong>{formatPrice(subtotal)}</strong>
            </div>
            <p>Paiement sécurisé en espèces à la livraison partout au Maroc.</p>

            {/* Direct Order Now button (placed ABOVE WhatsApp) */}
            <button
              type="button"
              onClick={() => setDirectOrderOpen(true)}
              className="button button-dark full-width mb-2.5 font-medium tracking-wide flex items-center justify-center gap-2 cursor-pointer shadow-sm hover:shadow transition-all"
            >
              <ShoppingBag size={15} className="text-[#dfcaa7]" />
              <span className="text-white">Commander maintenant</span>
            </button>

            {/* WhatsApp order form */}
            <OrderForm
              items={items}
              buttonLabel="Commander sur WhatsApp"
              buttonClassName="button button-whatsapp full-width"
            />

            <div className="summary-assurance">
              Aucun paiement en ligne · Paiement à la livraison
            </div>
          </aside>
        </div>
      )}

      {/* Direct DB Order Modal */}
      <DirectOrderModal
        isOpen={directOrderOpen}
        onClose={() => setDirectOrderOpen(false)}
        items={items}
        onSuccess={() => {
          clear()
        }}
      />
    </main>
  )
}
