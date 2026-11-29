import type { Metadata } from "next"
import { AdminToaster } from "@/components/admin/admin-toaster"

export const metadata: Metadata = {
  title: {
    default: "Admin Dashboard | nonTwins",
    template: "%s | nonTwins Admin",
  },
  description: "Portail d'administration nonTwins — Gestion de boutique et décants de luxe.",
  robots: { index: false, follow: false },
}

export default function AdminRootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <>
      {children}
      <AdminToaster />
    </>
  )
}
