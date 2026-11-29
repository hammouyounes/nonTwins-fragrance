"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import {
  LayoutDashboard,
  Package,
  Tag,
  ShoppingBag,
  Users,
  Settings,
  LogOut,
  Menu,
  X,
  ArrowUpRight,
  ShieldCheck,
  Loader2,
} from "lucide-react"
import { createBrowserClient } from "@/lib/supabase/client"
import { toast } from "sonner"

interface NavItem {
  label: string
  href: string
  icon: typeof LayoutDashboard
}

const navItems: NavItem[] = [
  { label: "Dashboard", href: "/admin", icon: LayoutDashboard },
  { label: "Products", href: "/admin/products", icon: Package },
  { label: "Promotions", href: "/admin/promotions", icon: Tag },
  { label: "Orders", href: "/admin/orders", icon: ShoppingBag },
  { label: "Customers", href: "/admin/customers", icon: Users },
  { label: "Settings", href: "/admin/settings", icon: Settings },
]

interface AdminShellProps {
  children: React.ReactNode
  userEmail?: string | null
}

export function AdminShell({ children, userEmail }: AdminShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  const pathname = usePathname()
  const router = useRouter()

  // Close mobile sidebar on route change
  useEffect(() => {
    setMobileOpen(false)
  }, [pathname])

  // Close mobile sidebar on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false)
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [])

  // If on login or unauthorized screen, isolate completely without sidebar or topbar
  if (pathname === "/admin/login" || pathname === "/admin/unauthorized") {
    return <>{children}</>
  }

  const isActive = (href: string) => {
    if (href === "/admin") return pathname === "/admin"
    return pathname.startsWith(href)
  }

  // Real Supabase Logout
  const handleLogout = async () => {
    try {
      setLoggingOut(true)
      const supabase = createBrowserClient()
      await supabase.auth.signOut()
      toast.success("Déconnexion réussie")
      router.push("/admin/login")
      router.refresh()
    } catch (err: any) {
      console.error("Erreur lors de la déconnexion Supabase:", err)
      toast.error("Erreur lors de la déconnexion : " + (err?.message || "Erreur"))
    } finally {
      setLoggingOut(false)
    }
  }

  const initials = userEmail
    ? userEmail.slice(0, 2).toUpperCase()
    : "NT"

  return (
    <div className="min-h-screen bg-[#fcfbf9] text-[#171716] flex flex-col font-sans">
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm lg:hidden transition-opacity"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar (Desktop sticky + Mobile drawer) */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 w-64 bg-[#faf8f5] border-r border-[#eae7e1] flex flex-col transition-transform duration-300 ease-in-out lg:translate-x-0 ${
          mobileOpen ? "translate-x-0 shadow-2xl" : "-translate-x-full"
        }`}
        aria-label="Navigation administration"
      >
        {/* Brand Header */}
        <div className="h-20 px-6 border-b border-[#eae7e1] flex items-center justify-between">
          <Link
            href="/admin"
            className="flex items-center gap-2 group focus:outline-none"
            aria-label="nonTwins Dashboard"
          >
            <span className="font-serif text-2xl font-medium tracking-tight text-[#171716]">
              nonTwins<span className="text-[#a78e6e]">.</span>
            </span>
            <span className="text-[9px] uppercase tracking-[0.2em] font-semibold text-[#8c806f] bg-[#edeae3] px-2 py-0.5 rounded">
              Admin
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-md text-[#777672] hover:text-[#171716] hover:bg-[#edeae3] transition-colors"
            aria-label="Fermer le menu"
          >
            <X size={20} />
          </button>
        </div>

        {/* Navigation List */}
        <div className="flex-1 py-6 px-4 overflow-y-auto">
          <div className="px-3 mb-2 text-[10px] uppercase font-semibold tracking-[0.18em] text-[#99948a]">
            Navigation
          </div>
          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon
              const active = isActive(item.href)
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-md text-xs font-medium transition-all ${
                    active
                      ? "bg-[#171716] text-white shadow-sm"
                      : "text-[#55534e] hover:text-[#171716] hover:bg-[#edeae3]"
                  }`}
                  aria-current={active ? "page" : undefined}
                >
                  <Icon
                    size={17}
                    className={active ? "text-[#dfcaa7]" : "text-[#7a7872]"}
                  />
                  <span className={active ? "text-white font-medium" : ""}>
                    {item.label}
                  </span>
                </Link>
              )
            })}
          </nav>
        </div>

        {/* Sidebar Footer */}
        <div className="p-4 border-t border-[#eae7e1] space-y-3 bg-[#f5f2ec]/60">
          {/* Quick link to live store */}
          <Link
            href="/"
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between px-3 py-2 text-xs text-[#5f5d57] hover:text-[#171716] rounded hover:bg-[#edeae3] transition-colors"
          >
            <span className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[#10b981]" />
              Voir la boutique
            </span>
            <ArrowUpRight size={14} className="text-[#99948a]" />
          </Link>

          {/* User / Real Logout */}
          <div className="pt-2 border-t border-[#eae7e1] flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#171716] text-[#dfcaa7] flex items-center justify-center text-xs font-serif font-medium shrink-0">
                {initials}
              </div>
              <div className="truncate">
                <p className="text-xs font-medium text-[#171716] truncate">
                  {userEmail ? userEmail.split("@")[0] : "Admin"}
                </p>
                <p className="text-[10px] text-[#7a7872] truncate">
                  {userEmail || "admin@nontwins.ma"}
                </p>
              </div>
            </div>

            {/* Real Logout Button */}
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="p-1.5 text-[#7a7872] hover:text-[#b91c1c] hover:bg-[#fee2e2]/60 rounded transition-colors disabled:opacity-50"
              title="Se déconnecter de la session admin"
              aria-label="Se déconnecter de la session admin"
            >
              {loggingOut ? (
                <Loader2 size={16} className="animate-spin text-[#b91c1c]" />
              ) : (
                <LogOut size={16} />
              )}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="lg:pl-64 flex flex-col flex-1 min-w-0">
        {/* Top Navbar */}
        <header className="h-16 px-6 lg:px-10 border-b border-[#eae7e1] bg-white/80 backdrop-blur-md sticky top-0 z-30 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-md text-[#55534e] hover:text-[#171716] hover:bg-[#edeae3] transition-colors"
              aria-label="Ouvrir le menu latéral"
            >
              <Menu size={20} />
            </button>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-[#8c806f] font-medium font-serif">nonTwins</span>
              <span className="text-[#c5c2bb]">/</span>
              <span className="text-[#171716] font-medium capitalize">
                {pathname === "/admin"
                  ? "Dashboard"
                  : pathname.replace("/admin/", "").replace("-", " ")}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#f2f0eb] border border-[#e4e1d9] text-[10px] font-medium text-[#5f5d57]">
              <ShieldCheck size={13} className="text-[#059669]" />
              <span>Admin authentifié</span>
            </div>

            <Link
              href="/"
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#171716] border border-[#dfddd7] rounded hover:bg-[#faf9f7] transition-colors"
            >
              <span>Boutique en direct</span>
              <ArrowUpRight size={13} />
            </Link>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-6 lg:p-10 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  )
}
