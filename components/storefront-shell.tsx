"use client"

import { usePathname } from "next/navigation"
import { CartProvider } from "@/lib/cart-context"
import { Header, Footer, WhatsAppFloat } from "@/components/storefront"

export function StorefrontShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const isAdmin = pathname?.startsWith("/admin")

  if (isAdmin) {
    return <>{children}</>
  }

  return (
    <CartProvider>
      <Header />
      {children}
      <Footer />
      <WhatsAppFloat />
    </CartProvider>
  )
}
