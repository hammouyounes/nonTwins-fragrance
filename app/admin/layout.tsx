import type { Metadata } from "next"
import { AdminShell } from "@/components/admin/admin-shell"

export const metadata: Metadata = {
  title: {
    default: "Admin Dashboard | nonTwins",
    template: "%s | nonTwins Admin",
  },
  description: "Portail d'administration nonTwins — Gestion de boutique et décants de luxe.",
  robots: { index: false, follow: false },
}

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return <AdminShell>{children}</AdminShell>
}
