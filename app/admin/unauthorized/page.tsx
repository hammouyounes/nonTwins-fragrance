"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { ShieldAlert, ArrowLeft, LogOut } from "lucide-react"
import { createBrowserClient } from "@/lib/supabase/client"

export default function AdminUnauthorizedPage() {
  const router = useRouter()

  const handleSignOut = async () => {
    const supabase = createBrowserClient()
    await supabase.auth.signOut()
    router.push("/admin/login")
    router.refresh()
  }

  return (
    <div className="min-h-screen bg-[#faf8f5] text-[#171716] flex flex-col justify-between p-6 sm:p-10 font-sans">
      <div className="max-w-5xl mx-auto w-full">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs text-[#706e68] hover:text-[#171716] transition-colors"
        >
          <ArrowLeft size={14} /> Retour à la boutique
        </Link>
      </div>

      <div className="w-full max-w-md mx-auto my-8">
        <div className="bg-white rounded-2xl border border-[#eae7e1] p-8 sm:p-10 shadow-sm text-center space-y-6">
          <div className="w-14 h-14 rounded-full bg-[#fef3c7] border border-[#fde68a] text-[#b45309] mx-auto flex items-center justify-center">
            <ShieldAlert size={28} />
          </div>

          <div className="space-y-2">
            <span className="text-[10px] uppercase font-semibold tracking-[0.2em] text-[#b45309]">
              Privilèges Insuffisants
            </span>
            <h1 className="font-serif text-2xl font-normal text-[#171716]">
              Accès Administrateur Restreint
            </h1>
            <p className="text-xs text-[#706e68] leading-relaxed">
              Votre compte est authentifié mais ne possède pas le rôle{" "}
              <code className="bg-[#f3f0e8] px-1.5 py-0.5 rounded text-[11px] text-[#171716] font-semibold">
                admin
              </code>
              . Seuls les comptes enregistrés dans la table des profils administrateurs
              peuvent accéder à ce portail.
            </p>
          </div>

          <div className="space-y-3 pt-2">
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full py-2.5 px-4 rounded-lg bg-[#171716] hover:bg-[#2b2a27] text-white text-xs font-medium flex items-center justify-center gap-2 transition-colors"
            >
              <LogOut size={15} />
              <span>Changer de compte</span>
            </button>

            <Link
              href="/"
              className="block w-full py-2.5 px-4 rounded-lg border border-[#dfddd7] hover:bg-[#f7f5f0] text-[#171716] text-xs font-medium transition-colors"
            >
              Retourner à la boutique
            </Link>
          </div>
        </div>
      </div>

      <div className="text-center text-xs text-[#9c9991]">
        © {new Date().getFullYear()} nonTwins — Sécurité et authenticité.
      </div>
    </div>
  )
}
