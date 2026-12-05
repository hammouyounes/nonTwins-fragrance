"use client"
import Link from "next/link"
import Image from "next/image"
import { useState } from "react"
import { usePathname } from "next/navigation"
import { Menu, ShoppingBag, ArrowUpRight, X, MessageCircle } from "lucide-react"
import type { Product } from "@/lib/products"
import { formatPrice } from "@/lib/products"
import { WHATSAPP_PHONE } from "@/lib/config"
import { useCart } from "@/lib/cart-context"

export function Header(){const {count}=useCart();const [open,setOpen]=useState(false);return <header className="site-header"><div className="header-inner"><Link className="wordmark" href="/" aria-label="nonTwins, accueil">nonTwins<span className="wordmark-dot">.</span></Link><nav className="desktop-nav" aria-label="Navigation principale"><Link href="/">Accueil</Link><Link href="/parfums">Nos parfums</Link><a href="/#histoire">À propos</a><a href="/#contact">Contact</a></nav><div className="header-actions"><Link href="/panier" className="bag-link" aria-label={`Panier, ${count} articles`}><ShoppingBag size={23}/><span className="bag-count">{count}</span></Link><button className="mobile-menu" aria-label={open?"Fermer le menu":"Ouvrir le menu"} aria-expanded={open} onClick={()=>setOpen(!open)}>{open?<X size={21}/>:<Menu size={21}/>}</button></div></div>{open&&<nav className="mobile-nav"><Link onClick={()=>setOpen(false)} href="/">Accueil</Link><Link onClick={()=>setOpen(false)} href="/parfums">Nos parfums</Link><a onClick={()=>setOpen(false)} href="/#histoire">À propos</a><a onClick={()=>setOpen(false)} href="/#contact">Contact</a></nav>}</header>}
export function WhatsAppFloat(){const message=encodeURIComponent("Bonjour nonTwins ! Je souhaite en savoir plus sur vos parfums.");return <a className="whatsapp-float" href={`https://wa.me/${WHATSAPP_PHONE}?text=${message}`} target="_blank" rel="noreferrer" aria-label="Contacter nonTwins sur WhatsApp" title="Contacter nonTwins sur WhatsApp"><MessageCircle aria-hidden="true" size={25}/></a>}
export function Footer(){return <footer className="footer" id="contact"><div className="footer-main"><div><Link className="wordmark" href="/">nonTwins<span className="wordmark-dot">.</span></Link><p className="footer-copy">L&apos;essence des grandes maisons,<br/>dans le format qui vous ressemble.</p></div><div><span className="footer-label">Explorer</span><Link href="/parfums">Nos parfums</Link><a href="/#histoire">Notre histoire</a><Link href="/panier">Votre panier</Link></div><div><span className="footer-label">Restons en contact</span><a href="https://instagram.com" target="_blank" rel="noreferrer">Instagram <ArrowUpRight size={13}/></a><a href={`https://wa.me/${WHATSAPP_PHONE}`} target="_blank" rel="noreferrer">WhatsApp <ArrowUpRight size={13}/></a><a href="mailto:bonjour@nontwins.ma">bonjour@nontwins.ma</a></div></div><div className="footer-bottom"><span>© 2026 nonTwins. Tous droits réservés.</span><span>Créé avec soin, au Maroc.</span></div></footer>}
export function ProductCard({product,index=0}:{product:Product;index?:number}){
  const pathname = usePathname()
  const starting = Math.min(...product.sizes.map((s) => s.price))
  const available = product.sizes.some((s) => s.available)
  const handleCardNavigate = () => {
    if (typeof window === "undefined") return
    if (pathname === "/parfums") {
      sessionStorage.setItem(
        "nontwins_catalog_back_url",
        `${window.location.pathname}${window.location.search}`
      )
    } else {
      sessionStorage.removeItem("nontwins_catalog_back_url")
    }
  }
  return (
    <article
      className={`product-card ${!available ? "product-card-unavailable" : ""}`}
      style={{ animationDelay: `${index * 70}ms` }}
      onClickCapture={handleCardNavigate}
    >
      <Link
        className="product-image"
        href={`/parfums/${product.slug}`}
        aria-label={`Découvrir ${product.name}`}
      >
        <Image
          src={product.image}
          alt={`Décant de parfum ${product.name}`}
          fill
          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
          style={{ objectFit: "cover", objectPosition: "center" }}
          className={!available ? "opacity-75 grayscale-[25%]" : ""}
        />
        <span
          className={`stock-pill ${
            available
              ? ""
              : "out !bg-[#fef2f2]/95 !text-[#991b1b] font-semibold border border-[#fecaca]"
          }`}
        >
          {available ? "Disponible" : "Rupture de stock"}
        </span>
        <span className="product-image-cta">
          {available ? (
            <>
              Découvrir <ArrowUpRight size={14} />
            </>
          ) : (
            <span className="text-[#991b1b] font-medium">Voir le parfum</span>
          )}
        </span>
      </Link>
      <div className="product-meta">
        <span className="product-brand">{product.brand}</span>
        <Link href={`/parfums/${product.slug}`} className="product-name">
          {product.name}
        </Link>
        <div className="product-bottom">
          <span className={!available ? "text-[#99948a] line-through font-normal" : ""}>
            Dès {formatPrice(starting)}
          </span>
          <span className="product-category">{product.category}</span>
        </div>
      </div>
    </article>
  )
}
export function SectionHeading({eyebrow,title,link}:{eyebrow:string;title:string;link?:string}){return <div className="section-heading"><div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2></div>{link&&<Link className="text-link" href={link}>Toute la collection <ArrowUpRight size={15}/></Link>}</div>}
