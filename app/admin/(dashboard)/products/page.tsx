import Link from "next/link"
import { Package, ArrowLeft } from "lucide-react"

export default function AdminProductsPage() {
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Link
          href="/admin"
          className="inline-flex items-center gap-1.5 text-xs text-[#777672] hover:text-[#171716] transition-colors"
        >
          <ArrowLeft size={14} /> Retour au Dashboard
        </Link>
      </div>

      <div className="bg-white rounded-xl border border-[#eae7e1] p-10 text-center space-y-4 max-w-xl mx-auto shadow-sm">
        <div className="w-12 h-12 rounded-full bg-[#faf8f5] border border-[#edeae3] mx-auto flex items-center justify-center text-[#171716]">
          <Package size={22} />
        </div>
        <div className="space-y-2">
          <span className="text-[10px] uppercase font-semibold tracking-[0.2em] text-[#a78e6e]">
            Section Prête
          </span>
          <h1 className="font-serif text-2xl text-[#171716]">
            Gestion des Produits
          </h1>
          <p className="text-xs text-[#706e68] leading-relaxed">
            La route et la navigation pour les produits sont prêtes. Ce module accueillera
            la gestion de vos fragrances, formats décant (10 ML & 20 ML) et stocks lors de la prochaine étape.
          </p>
        </div>
      </div>
    </div>
  )
}
