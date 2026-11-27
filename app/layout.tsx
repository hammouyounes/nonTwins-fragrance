import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { CartProvider } from '@/lib/cart-context'
import { Header, Footer, WhatsAppFloat } from '@/components/storefront'
import './globals.css'

export const metadata: Metadata = {
  title: { default: 'nonTwins — Le luxe du parfum, à votre portée', template: '%s | nonTwins' },
  description: 'Découvrez vos parfums de créateurs préférés en format décant 10 ou 20 ML. Fragrances authentiques, sélectionnées avec soin au Maroc.',
  generator: 'nonTwins',
  icons: { icon: '/icon.svg' },
}
export const viewport: Viewport = { colorScheme: 'light', themeColor: '#ffffff', width: 'device-width', initialScale: 1 }
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
 return <html lang="fr"><body className="antialiased"><CartProvider><Header/>{children}<Footer/><WhatsAppFloat/></CartProvider>{process.env.NODE_ENV === 'production' && <Analytics />}</body></html>
}
