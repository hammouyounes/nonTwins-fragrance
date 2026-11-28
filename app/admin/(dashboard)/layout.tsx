import { redirect } from "next/navigation"
import { verifyAdminAuth } from "@/lib/supabase/admin-auth"
import { AdminShell } from "@/components/admin/admin-shell"

export default async function ProtectedDashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const { isAuthenticated, isAdmin, user } = await verifyAdminAuth()

  // 1. Unauthenticated users are redirected to login
  if (!isAuthenticated) {
    redirect("/admin/login")
  }

  // 2. Authenticated users without admin role are redirected to unauthorized
  if (!isAdmin) {
    redirect("/admin/unauthorized")
  }

  // 3. User is authenticated and verified as admin
  return <AdminShell userEmail={user?.email}>{children}</AdminShell>
}
