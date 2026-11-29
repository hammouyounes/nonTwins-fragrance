"use client"

import { useState, Suspense } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { Eye, EyeOff, Lock, Mail, ArrowRight, ArrowLeft, AlertCircle, Loader2 } from "lucide-react"
import { createBrowserClient } from "@/lib/supabase/client"
import { toast } from "sonner"

export default function AdminLoginPage() {
  return (
    <Suspense fallback={<AdminLoginFallback />}>
      <AdminLoginForm />
    </Suspense>
  )
}

function AdminLoginFallback() {
  return (
    <div className="min-h-screen bg-[#faf8f5] flex items-center justify-center p-6">
      <div className="w-10 h-10 border-2 border-[#171716] border-t-transparent rounded-full animate-spin" />
    </div>
  )
}

function AdminLoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const redirectTo = searchParams.get("redirectTo") || "/admin"

  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)

    try {
      const supabase = createBrowserClient()

      // 1. Sign in with Supabase Auth
      const { data, error: signInError } =
        await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        })

      if (signInError) {
        const msg = signInError.message === "Invalid login credentials"
          ? "Identifiants invalides. Veuillez vérifier votre adresse e-mail et votre mot de passe."
          : signInError.message
        setError(msg)
        toast.error(msg)
        setLoading(false)
        return
      }

      if (!data.user) {
        const msg = "Impossible de récupérer la session utilisateur."
        setError(msg)
        toast.error(msg)
        setLoading(false)
        return
      }

      // 2. Verify admin role in profiles table / is_admin RPC
      let isAdmin = false

      // Try RPC first
      try {
        const { data: rpcIsAdmin, error: rpcErr } = await supabase.rpc(
          "is_admin"
        )
        if (!rpcErr && typeof rpcIsAdmin === "boolean") {
          isAdmin = rpcIsAdmin
        }
      } catch {
        // Fallback to table query
      }

      // If RPC was false or not present, query profiles directly
      if (!isAdmin) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", data.user.id)
          .single()

        if (profile?.role === "admin") {
          isAdmin = true
        }
      }

      // If user is not an admin, sign out and reject access
      if (!isAdmin) {
        await supabase.auth.signOut()
        const msg = "Accès refusé : Ce compte ne possède pas les privilèges administrateur nécessaires."
        setError(msg)
        toast.error(msg)
        setLoading(false)
        return
      }

      // 3. Admin verified successfully -> redirect to dashboard
      toast.success("Connexion réussie. Bienvenue sur le tableau de bord !")
      router.push(redirectTo)
      router.refresh()
    } catch (err: any) {
      const msg = err?.message || "Une erreur inattendue est survenue."
      setError(msg)
      toast.error(msg)
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#faf8f5] text-[#171716] flex flex-col justify-between p-6 sm:p-10 font-sans selection:bg-[#dedbd2]">
      {/* Top Brand Link */}
      <div className="flex items-center justify-between max-w-5xl mx-auto w-full">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs text-[#706e68] hover:text-[#171716] transition-colors"
        >
          <ArrowLeft size={14} /> Retour à la boutique
        </Link>
        <span className="text-[10px] uppercase font-semibold tracking-[0.2em] text-[#a78e6e] bg-[#edeae3] px-2.5 py-1 rounded">
          Portail Sécurisé
        </span>
      </div>

      {/* Main Login Card */}
      <div className="w-full max-w-md mx-auto my-8">
        <div className="bg-white rounded-2xl border border-[#eae7e1] p-8 sm:p-10 shadow-sm relative overflow-hidden">
          {/* Header */}
          <div className="text-center space-y-3 mb-8">
            <Link
              href="/"
              className="inline-block font-serif text-3xl font-medium tracking-tight text-[#171716]"
            >
              nonTwins<span className="text-[#a78e6e]">.</span>
            </Link>
            <div className="w-8 h-[1px] bg-[#a78e6e] mx-auto opacity-60" />
            <h1 className="font-serif text-xl font-normal text-[#171716]">
              Connexion Administration
            </h1>
            <p className="text-xs text-[#777672] leading-relaxed">
              Veuillez saisir vos identifiants pour accéder à l&apos;espace de gestion.
            </p>
          </div>

          {/* Error Banner */}
          {error && (
            <div
              className="mb-6 p-3.5 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] flex items-start gap-2.5 text-xs animate-in fade-in"
              role="alert"
            >
              <AlertCircle size={16} className="shrink-0 mt-0.5 text-[#dc2626]" />
              <div className="leading-relaxed">{error}</div>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Email Field */}
            <div className="space-y-1.5">
              <label
                htmlFor="admin-email"
                className="block text-xs font-medium text-[#403e39]"
              >
                Adresse e-mail
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 pointer-events-none text-[#99948a]">
                  <Mail size={16} />
                </span>
                <input
                  id="admin-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@nontwins.ma"
                  autoComplete="email"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-lg border border-[#dfddd7] bg-white text-xs text-[#171716] placeholder:text-[#a8a59d] focus:outline-none focus:border-[#171716] focus:ring-1 focus:ring-[#171716] transition-all"
                />
              </div>
            </div>

            {/* Password Field */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="admin-password"
                  className="block text-xs font-medium text-[#403e39]"
                >
                  Mot de passe
                </label>
              </div>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 pointer-events-none text-[#99948a]">
                  <Lock size={16} />
                </span>
                <input
                  id="admin-password"
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  autoComplete="current-password"
                  className="w-full pl-10 pr-10 py-2.5 rounded-lg border border-[#dfddd7] bg-white text-xs text-[#171716] placeholder:text-[#a8a59d] focus:outline-none focus:border-[#171716] focus:ring-1 focus:ring-[#171716] transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 flex items-center pr-3 text-[#99948a] hover:text-[#171716] transition-colors focus:outline-none"
                  aria-label={
                    showPassword
                      ? "Masquer le mot de passe"
                      : "Afficher le mot de passe"
                  }
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 py-3 px-4 rounded-lg bg-[#171716] hover:bg-[#2b2a27] text-white text-xs font-medium tracking-wide flex items-center justify-center gap-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
            >
              {loading ? (
                <>
                  <Loader2 size={16} className="animate-spin text-[#dfcaa7]" />
                  <span className="text-white">Vérification des accès...</span>
                </>
              ) : (
                <>
                  <span className="text-white">Accéder au Dashboard</span>
                  <ArrowRight size={14} className="text-white" />
                </>
              )}
            </button>
          </form>

          {/* Card Footer */}
          <div className="mt-8 pt-6 border-t border-[#f0ede7] text-center">
            <p className="text-[11px] text-[#8c8982] leading-relaxed">
              Cet espace est strictement réservé aux administrateurs nonTwins.
              Toute tentative d&apos;accès non autorisée est enregistrée.
            </p>
          </div>
        </div>
      </div>

      {/* Page Footer */}
      <div className="text-center text-xs text-[#9c9991]">
        © {new Date().getFullYear()} nonTwins — Le luxe du parfum, à votre portée.
      </div>
    </div>
  )
}
