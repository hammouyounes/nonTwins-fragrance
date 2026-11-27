"use client"
import { useId, useState, type FormEvent } from "react"
import { ArrowUpRight, MessageCircle } from "lucide-react"
import type { Product } from "@/lib/products"
import { WHATSAPP_PHONE } from "@/lib/config"

type OrderLine = { product: Product; size: "10 ML" | "20 ML"; quantity: number }

export function OrderForm({ items, buttonLabel, buttonClassName = "button button-whatsapp full-width" }: { items: OrderLine[]; buttonLabel: string; buttonClassName?: string }) {
  const formId = useId()
  const [isOpen, setIsOpen] = useState(false)

  function sendOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const customerName = String(formData.get("name") ?? "").trim()
    const customerPhone = String(formData.get("phone") ?? "").trim()
    const customerAddress = String(formData.get("address") ?? "").trim()
    const orderTotal = items.reduce((sum, item) => sum + (item.product.sizes.find((option) => option.size === item.size)?.price ?? 0) * item.quantity, 0)
    const orderLines = items.map((item, index) => {
      const unitPrice = item.product.sizes.find((option) => option.size === item.size)?.price ?? 0
      return `${index + 1}. ${item.product.name} — ${item.size}\n   Quantité : ${item.quantity}\n   Prix unitaire : ${unitPrice} DH\n   Total : ${unitPrice * item.quantity} DH`
    }).join("\n\n")
    const message = `Bonjour nonTwins !\nJe souhaite passer cette commande.\n\nNom : ${customerName}\nTéléphone : ${customerPhone}\nAdresse de livraison : ${customerAddress}\n\n${orderLines}\n\nTotal de la commande : ${orderTotal} DH\n\nMerci de me confirmer la disponibilité et les modalités de livraison.`
    window.location.assign(`https://wa.me/${WHATSAPP_PHONE}?text=${encodeURIComponent(message)}`)
  }

  return <div className="order-form-wrap">
    <button type="button" className={buttonClassName} aria-expanded={isOpen} aria-controls={formId} onClick={() => setIsOpen((open) => !open)}>
      {isOpen ? "Masquer les informations" : buttonLabel}
      {isOpen ? <ArrowUpRight size={15} className="order-form-chevron"/> : <MessageCircle size={16}/>}
    </button>
    {isOpen && <form id={formId} className="order-form-panel" onSubmit={sendOrder}>
      <span className="eyebrow">Vos coordonnées</span>
      <p className="order-form-intro">Renseignez vos informations pour préparer votre commande.</p>
      <label className="order-field" htmlFor={`${formId}-name`}>Nom complet<input id={`${formId}-name`} name="name" type="text" autoComplete="name" required maxLength={100} placeholder="Votre nom"/></label>
      <label className="order-field" htmlFor={`${formId}-phone`}>Téléphone<input id={`${formId}-phone`} name="phone" type="tel" autoComplete="tel" required maxLength={24} pattern="[+0-9][0-9\\s().-]{7,19}" placeholder="+212 6 00 00 00 00"/></label>
      <label className="order-field" htmlFor={`${formId}-address`}>Adresse de livraison<textarea id={`${formId}-address`} name="address" autoComplete="street-address" required maxLength={300} rows={3} placeholder="Ville, quartier, rue et numéro"/></label>
      <button type="submit" className="button button-dark full-width">Envoyer la commande sur WhatsApp <ArrowUpRight size={15}/></button>
      <p className="order-privacy">Ces informations seront transmises à nonTwins via WhatsApp pour traiter votre commande.</p>
    </form>}
  </div>
}
