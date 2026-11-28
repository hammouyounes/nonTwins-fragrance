import Link from "next/link"
import {
  Package,
  Tag,
  ShoppingBag,
  Users,
  Settings,
  ShieldCheck,
  Layers,
  ArrowRight,
  Database,
} from "lucide-react"

export default function AdminDashboardPage() {
  return (
    <div className="space-y-10">
      {/* Welcome Banner */}
      <section className="bg-white rounded-xl border border-[#eae7e1] p-8 lg:p-10 shadow-sm relative overflow-hidden">
        <div className="max-w-2xl relative z-10 space-y-4">
          <span className="inline-block text-[10px] uppercase font-semibold tracking-[0.22em] text-[#a78e6e]">
            Espace d&apos;administration · Étape 1
          </span>
          <h1 className="font-serif text-3xl lg:text-4xl font-normal tracking-tight text-[#171716] leading-tight">
            Bienvenue sur le tableau de bord{" "}
            <em className="text-[#a78e6e] not-italic italic font-normal">
              nonTwins.
            </em>
          </h1>
          <p className="text-sm leading-relaxed text-[#686660]">
            Votre espace d&apos;administration a été configuré avec succès.
            La connexion à Supabase est établie, le routage Next.js est en place,
            et la structure est prête pour accueillir les modules de gestion
            au fur et à mesure des prochaines étapes.
          </p>
        </div>

        {/* Decorative Watermark */}
        <div className="absolute right-6 -bottom-8 pointer-events-none select-none font-serif text-[130px] font-medium text-[#f6f4ee]/70 leading-none">
          nT.
        </div>
      </section>

      {/* System Status Cards */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white p-6 rounded-lg border border-[#eae7e1] space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase font-semibold tracking-wider text-[#8c806f]">
              Base de données
            </span>
            <Database size={16} className="text-[#a78e6e]" />
          </div>
          <p className="text-lg font-serif font-medium text-[#171716]">
            Supabase Configuré
          </p>
          <p className="text-xs text-[#706e68] leading-relaxed">
            Clients navigateur et serveur prêts avec gestion sécurisée des cookies
            et clé d&apos;accès publishable.
          </p>
          <div className="pt-2 flex items-center gap-2 text-[11px] font-medium text-[#059669]">
            <ShieldCheck size={14} />
            <span>Architecture sécurisée</span>
          </div>
        </div>

        <div className="bg-white p-6 rounded-lg border border-[#eae7e1] space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase font-semibold tracking-wider text-[#8c806f]">
              Routage & Layout
            </span>
            <Layers size={16} className="text-[#a78e6e]" />
          </div>
          <p className="text-lg font-serif font-medium text-[#171716]">
            App Router Next.js
          </p>
          <p className="text-xs text-[#706e68] leading-relaxed">
            Route dédiée <code className="bg-[#f3f0e8] px-1.5 py-0.5 rounded text-[11px] text-[#171716]">/admin</code> isolée de la vitrine storefront avec navigation responsive.
          </p>
          <div className="pt-2 flex items-center gap-2 text-[11px] font-medium text-[#5f5d57]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#10b981]" />
            <span>Desktop & Mobile actif</span>
          </div>
        </div>

        <div className="bg-white p-6 rounded-lg border border-[#eae7e1] space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase font-semibold tracking-wider text-[#8c806f]">
              Design System
            </span>
            <span className="text-xs font-serif italic text-[#a78e6e]">nonTwins</span>
          </div>
          <p className="text-lg font-serif font-medium text-[#171716]">
            Modern Luxury
          </p>
          <p className="text-xs text-[#706e68] leading-relaxed">
            Typographie Playfair Display & DM Sans, teintes chaudes et finitions soignées
            dédiées à la parfumerie de luxe.
          </p>
          <div className="pt-2 flex items-center gap-2 text-[11px] font-medium text-[#5f5d57]">
            <span>Cohérence visuelle assurée</span>
          </div>
        </div>
      </section>

      {/* Modules Roadmap Grid */}
      <section className="space-y-4">
        <div>
          <h2 className="font-serif text-xl font-normal text-[#171716]">
            Sections préparées pour les prochaines étapes
          </h2>
          <p className="text-xs text-[#777672] mt-1">
            Chaque module sera implémenté progressivement selon vos directives.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <Link
            href="/admin/products"
            className="group bg-white p-5 rounded-lg border border-[#eae7e1] hover:border-[#171716] transition-all flex flex-col justify-between"
          >
            <div className="space-y-2.5">
              <div className="w-9 h-9 rounded-md bg-[#faf8f5] border border-[#edeae3] flex items-center justify-center text-[#171716] group-hover:bg-[#171716] group-hover:text-white transition-colors">
                <Package size={17} />
              </div>
              <h3 className="font-serif text-base font-medium text-[#171716]">
                Catalogue & Parfums
              </h3>
              <p className="text-xs text-[#777672] leading-relaxed">
                Gestion des fragrances, décants (10 ML & 20 ML), pyramides olfactives et stocks.
              </p>
            </div>
            <div className="pt-4 flex items-center gap-1.5 text-xs font-medium text-[#a78e6e] group-hover:text-[#171716] transition-colors">
              <span>Accéder à la section</span>
              <ArrowRight size={13} className="group-hover:translate-x-0.5 transition-transform" />
            </div>
          </Link>

          <Link
            href="/admin/orders"
            className="group bg-white p-5 rounded-lg border border-[#eae7e1] hover:border-[#171716] transition-all flex flex-col justify-between"
          >
            <div className="space-y-2.5">
              <div className="w-9 h-9 rounded-md bg-[#faf8f5] border border-[#edeae3] flex items-center justify-center text-[#171716] group-hover:bg-[#171716] group-hover:text-white transition-colors">
                <ShoppingBag size={17} />
              </div>
              <h3 className="font-serif text-base font-medium text-[#171716]">
                Commandes & Ventes
              </h3>
              <p className="text-xs text-[#777672] leading-relaxed">
                Suivi des commandes directes, commandes WhatsApp et statut de préparation.
              </p>
            </div>
            <div className="pt-4 flex items-center gap-1.5 text-xs font-medium text-[#a78e6e] group-hover:text-[#171716] transition-colors">
              <span>Accéder à la section</span>
              <ArrowRight size={13} className="group-hover:translate-x-0.5 transition-transform" />
            </div>
          </Link>

          <Link
            href="/admin/promotions"
            className="group bg-white p-5 rounded-lg border border-[#eae7e1] hover:border-[#171716] transition-all flex flex-col justify-between"
          >
            <div className="space-y-2.5">
              <div className="w-9 h-9 rounded-md bg-[#faf8f5] border border-[#edeae3] flex items-center justify-center text-[#171716] group-hover:bg-[#171716] group-hover:text-white transition-colors">
                <Tag size={17} />
              </div>
              <h3 className="font-serif text-base font-medium text-[#171716]">
                Promotions & Codes
              </h3>
              <p className="text-xs text-[#777672] leading-relaxed">
                Configuration des remises, offres spéciales et bannières promotionnelles.
              </p>
            </div>
            <div className="pt-4 flex items-center gap-1.5 text-xs font-medium text-[#a78e6e] group-hover:text-[#171716] transition-colors">
              <span>Accéder à la section</span>
              <ArrowRight size={13} className="group-hover:translate-x-0.5 transition-transform" />
            </div>
          </Link>

          <Link
            href="/admin/customers"
            className="group bg-white p-5 rounded-lg border border-[#eae7e1] hover:border-[#171716] transition-all flex flex-col justify-between"
          >
            <div className="space-y-2.5">
              <div className="w-9 h-9 rounded-md bg-[#faf8f5] border border-[#edeae3] flex items-center justify-center text-[#171716] group-hover:bg-[#171716] group-hover:text-white transition-colors">
                <Users size={17} />
              </div>
              <h3 className="font-serif text-base font-medium text-[#171716]">
                Clients & Contacts
              </h3>
              <p className="text-xs text-[#777672] leading-relaxed">
                Répertoire client, historique d&apos;achat et coordonnées de livraison.
              </p>
            </div>
            <div className="pt-4 flex items-center gap-1.5 text-xs font-medium text-[#a78e6e] group-hover:text-[#171716] transition-colors">
              <span>Accéder à la section</span>
              <ArrowRight size={13} className="group-hover:translate-x-0.5 transition-transform" />
            </div>
          </Link>

          <Link
            href="/admin/settings"
            className="group bg-white p-5 rounded-lg border border-[#eae7e1] hover:border-[#171716] transition-all flex flex-col justify-between"
          >
            <div className="space-y-2.5">
              <div className="w-9 h-9 rounded-md bg-[#faf8f5] border border-[#edeae3] flex items-center justify-center text-[#171716] group-hover:bg-[#171716] group-hover:text-white transition-colors">
                <Settings size={17} />
              </div>
              <h3 className="font-serif text-base font-medium text-[#171716]">
                Paramètres
              </h3>
              <p className="text-xs text-[#777672] leading-relaxed">
                Configuration de la boutique, numéro WhatsApp et réglages généraux.
              </p>
            </div>
            <div className="pt-4 flex items-center gap-1.5 text-xs font-medium text-[#a78e6e] group-hover:text-[#171716] transition-colors">
              <span>Accéder à la section</span>
              <ArrowRight size={13} className="group-hover:translate-x-0.5 transition-transform" />
            </div>
          </Link>
        </div>
      </section>
    </div>
  )
}
