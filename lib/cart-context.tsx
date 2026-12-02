"use client"
import { createContext, useContext, useEffect, useMemo, useState } from "react"
import type { Product } from "./products"
import { WHATSAPP_PHONE } from "./config"

export type CartItem = { product: Product; size: string; quantity: number }
type CartContextValue = {
  items: CartItem[]
  count: number
  subtotal: number
  add: (product: Product, size: CartItem["size"], quantity: number) => void
  update: (slug: string, size: CartItem["size"], quantity: number) => void
  remove: (slug: string, size: CartItem["size"]) => void
  clear: () => void
  whatsapp: () => string
}
const CartContext = createContext<CartContextValue | null>(null)
export function CartProvider({ children }: { children: React.ReactNode }) {
 const [items,setItems]=useState<CartItem[]>([])
 const [hydrated,setHydrated]=useState(false)
 useEffect(()=>{ try { const saved=window.localStorage.getItem("nontwins-cart"); if(saved) setItems(JSON.parse(saved)) } catch { window.localStorage.removeItem("nontwins-cart") } finally { setHydrated(true) } },[])
 useEffect(()=>{ if(hydrated) window.localStorage.setItem("nontwins-cart",JSON.stringify(items)) },[items,hydrated])
 const add=(product:Product,size:CartItem["size"],quantity:number)=>setItems(current=>{const match=current.find(i=>i.product.id===product.id&&i.size===size);return match?current.map(i=>i===match?{...i,quantity:i.quantity+quantity}:i):[...current,{product,size,quantity}]})
 const update=(slug:string,size:CartItem["size"],quantity:number)=>setItems(current=>quantity<1?current.filter(i=>!(i.product.slug===slug&&i.size===size)):current.map(i=>i.product.slug===slug&&i.size===size?{...i,quantity}:i))
 const remove=(slug:string,size:CartItem["size"])=>setItems(current=>current.filter(i=>!(i.product.slug===slug&&i.size===size)))
 const clear=()=>setItems([])
 const subtotal=items.reduce((sum,item)=>sum+(item.product.sizes.find(s=>s.size===item.size)?.price??0)*item.quantity,0)
 const whatsapp=()=>{if(!items.length)return "";const lines=items.map((item,index)=>{const price=item.product.sizes.find(s=>s.size===item.size)?.price??0;return `${index+1}. ${item.product.name} — ${item.size}\n   Quantité : ${item.quantity}\n   Prix unitaire : ${price} DH\n   Total : ${price*item.quantity} DH`}).join("\n\n");return `https://wa.me/${WHATSAPP_PHONE}?text=${encodeURIComponent(`Bonjour nonTwins !\nJe souhaite passer cette commande :\n\n${lines}\n\nTotal de la commande : ${subtotal} DH\n\nMerci de me confirmer la disponibilité et les modalités de livraison.`)}`}
 const value=useMemo(()=>({items,count:items.reduce((n,item)=>n+item.quantity,0),subtotal,add,update,remove,clear,whatsapp}),[items,subtotal])
 return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}
export function useCart(){const context=useContext(CartContext);if(!context)throw new Error("useCart doit être utilisé dans CartProvider");return context}
export function productWhatsApp(product:Product,size:string,quantity:number,price:number){const message=`Bonjour nonTwins !\nJe souhaite commander :\n- Parfum : ${product.name}\n- Format : ${size}\n- Quantité : ${quantity}\n- Prix unitaire : ${price} DH\n- Total : ${price*quantity} DH\n\nMerci !`;return `https://wa.me/${WHATSAPP_PHONE}?text=${encodeURIComponent(message)}`}
