"use client"

import { useState, useEffect, useMemo, useCallback } from "react"
import Link from "next/link"
import Image from "next/image"
import {
  Package,
  Plus,
  Search,
  SlidersHorizontal,
  RefreshCw,
  AlertCircle,
  Sparkles,
  ExternalLink,
  Layers,
  CheckCircle2,
  XCircle,
} from "lucide-react"
import { createBrowserClient } from "@/lib/supabase/client"

export interface ProductVariant {
  id: string
  size_ml: number
  price: number
  stock_quantity: number
  is_available: boolean
}

export interface ProductImage {
  id: string
  image_url: string
  alt_text: string | null
  is_primary: boolean
}

export interface ProductRecord {
  id: string
  name: string
  slug: string
  brand: string
  description: string | null
  product_type: "decant" | "perfume_complet" | string
  gender: "men" | "women" | "both" | string
  category: string | null
  fragrance_family: string | null
  is_active: boolean
  is_featured: boolean
  created_at: string
  updated_at: string
  product_variants?: ProductVariant[]
  product_images?: ProductImage[]
}

export default function AdminProductsPage() {
  const [products, setProducts] = useState<ProductRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState("")
  const [typeFilter, setTypeFilter] = useState<string>("all")
  const [statusFilter, setStatusFilter] = useState<string>("all")

  const supabase = createBrowserClient()

  const fetchProducts = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true)
    else setLoading(true)
    setError(null)

    try {
      const { data, error: fetchError } = await supabase
        .from("products")
        .select(`
          *,
          product_variants (
            id,
            size_ml,
            price,
            stock_quantity,
            is_available
          ),
          product_images (
            id,
            image_url,
            alt_text,
            is_primary
          )
        `)
        .order("created_at", { ascending: false })

      if (fetchError) {
        throw new Error(fetchError.message)
      }

      setProducts(data || [])
    } catch (err: any) {
      setError(
        err?.message ||
          "Impossible de charger les produits. Veuillez vérifier votre connexion Supabase."
      )
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [supabase])

  useEffect(() => {
    fetchProducts()
  }, [fetchProducts])

  // Filtered & searched products
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      // Search text in name, brand, category, slug
      const q = searchQuery.toLowerCase().trim()
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        (p.category && p.category.toLowerCase().includes(q)) ||
        (p.slug && p.slug.toLowerCase().includes(q))

      // Type filter
      const matchesType =
        typeFilter === "all" || p.product_type === typeFilter

      // Status filter
      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "active" && p.is_active) ||
        (statusFilter === "inactive" && !p.is_active) ||
        (statusFilter === "featured" && p.is_featured)

      return matchesSearch && matchesType && matchesStatus
    })
  }, [products, searchQuery, typeFilter, statusFilter])

  return (
    <div className="space-y-6 font-sans">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#eae7e1] pb-6">
        <div>
          <span className="text-[10px] uppercase font-semibold tracking-[0.2em] text-[#a78e6e]">
            Gestion du Catalogue
          </span>
          <h1 className="font-serif text-2xl lg:text-3xl font-normal text-[#171716] mt-0.5">
            Parfums & Décants
          </h1>
          <p className="text-xs text-[#777672] mt-1">
            Consultez, recherchez et ajoutez les fragrances de votre catalogue Supabase.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => fetchProducts(true)}
            disabled={loading || refreshing}
            className="p-2.5 rounded-lg border border-[#dfddd7] bg-white hover:bg-[#faf9f7] text-[#55534e] hover:text-[#171716] transition-colors disabled:opacity-50"
            title="Rafraîchir la liste"
            aria-label="Rafraîchir les produits"
          >
            <RefreshCw
              size={15}
              className={refreshing ? "animate-spin text-[#a78e6e]" : ""}
            />
          </button>

          <Link
            href="/admin/products/new"
            className="px-4 py-2.5 rounded-lg bg-[#171716] hover:bg-[#2b2a27] text-white text-xs font-medium tracking-wide flex items-center gap-2 transition-all shadow-sm"
          >
            <Plus size={15} />
            <span>Ajouter un parfum</span>
          </Link>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="bg-white rounded-xl border border-[#eae7e1] p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 shadow-sm">
        {/* Search input */}
        <div className="relative flex-1">
          <Search
            size={16}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#99948a] pointer-events-none"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Rechercher par nom, marque, catégorie ou slug..."
            className="w-full pl-10 pr-4 py-2 rounded-lg border border-[#dfddd7] bg-[#faf9f7] text-xs text-[#171716] placeholder:text-[#99948a] focus:outline-none focus:border-[#171716] focus:bg-white transition-all"
          />
        </div>

        {/* Filter dropdowns */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 text-xs text-[#706e68] pl-1">
            <SlidersHorizontal size={13} className="text-[#99948a]" />
            <span className="hidden sm:inline">Filtres:</span>
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-[#dfddd7] bg-white text-xs text-[#171716] focus:outline-none focus:border-[#171716]"
            aria-label="Filtrer par type"
          >
            <option value="all">Tous les types</option>
            <option value="decant">Décants</option>
            <option value="perfume_complet">Flacons complets</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-[#dfddd7] bg-white text-xs text-[#171716] focus:outline-none focus:border-[#171716]"
            aria-label="Filtrer par statut"
          >
            <option value="all">Tous les statuts</option>
            <option value="active">Actifs en boutique</option>
            <option value="inactive">Inactifs / Masqués</option>
            <option value="featured">Mis en avant (★)</option>
          </select>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div
          className="p-4 rounded-xl bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] flex items-start justify-between gap-3 text-xs shadow-sm"
          role="alert"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle size={16} className="shrink-0 mt-0.5 text-[#dc2626]" />
            <div>
              <p className="font-semibold">Erreur de chargement</p>
              <p className="mt-0.5">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => fetchProducts(true)}
            className="px-3 py-1 bg-white border border-[#fca5a5] hover:bg-[#fef2f2] rounded text-xs font-medium text-[#991b1b] transition-colors"
          >
            Réessayer
          </button>
        </div>
      )}

      {/* Table Content */}
      <div className="bg-white rounded-xl border border-[#eae7e1] overflow-hidden shadow-sm">
        {loading ? (
          /* Loading State */
          <div className="p-16 text-center space-y-3">
            <div className="w-9 h-9 border-2 border-[#171716] border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs text-[#706e68]">
              Chargement des parfums depuis Supabase...
            </p>
          </div>
        ) : filteredProducts.length === 0 ? (
          /* Empty State */
          <div className="p-14 text-center space-y-4 max-w-md mx-auto">
            <div className="w-12 h-12 rounded-full bg-[#faf8f5] border border-[#edeae3] mx-auto flex items-center justify-center text-[#99948a]">
              <Package size={22} />
            </div>
            <div className="space-y-1.5">
              <h3 className="font-serif text-lg text-[#171716]">
                {searchQuery || typeFilter !== "all" || statusFilter !== "all"
                  ? "Aucun résultat trouvé"
                  : "Votre catalogue est vide"}
              </h3>
              <p className="text-xs text-[#706e68] leading-relaxed">
                {searchQuery || typeFilter !== "all" || statusFilter !== "all"
                  ? "Essayez de modifier vos termes de recherche ou de réinitialiser vos filtres."
                  : "Commencez par ajouter votre premier parfum avec ses contenances (10 ML, 20 ML) et ses visuels."}
              </p>
            </div>
            {searchQuery || typeFilter !== "all" || statusFilter !== "all" ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("")
                  setTypeFilter("all")
                  setStatusFilter("all")
                }}
                className="text-xs text-[#a78e6e] underline underline-offset-4 hover:text-[#171716]"
              >
                Réinitialiser les filtres
              </button>
            ) : (
              <Link
                href="/admin/products/new"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#171716] hover:bg-[#2b2a27] text-white text-xs font-medium transition-colors"
              >
                <Plus size={14} />
                <span>Ajouter un premier parfum</span>
              </Link>
            )}
          </div>
        ) : (
          /* Data Table */
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#faf9f7] border-b border-[#eae7e1] text-[10px] uppercase font-semibold tracking-wider text-[#8c8982]">
                <tr>
                  <th scope="col" className="py-3.5 px-4">
                    Parfum & Maison
                  </th>
                  <th scope="col" className="py-3.5 px-4">
                    Type & Catégorie
                  </th>
                  <th scope="col" className="py-3.5 px-4">
                    Variantes & Prix
                  </th>
                  <th scope="col" className="py-3.5 px-4">
                    Statut
                  </th>
                  <th scope="col" className="py-3.5 px-4">
                    Date de création
                  </th>
                  <th scope="col" className="py-3.5 px-4 text-right">
                    Vitrine
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f2f0eb]">
                {filteredProducts.map((product) => {
                  // Primary or first image
                  const primaryImg =
                    product.product_images?.find((img) => img.is_primary) ||
                    product.product_images?.[0]

                  // Sorted variants
                  const sortedVariants = [
                    ...(product.product_variants || []),
                  ].sort((a, b) => a.size_ml - b.size_ml)

                  // Formatted date
                  const dateStr = new Date(product.created_at).toLocaleDateString(
                    "fr-FR",
                    {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    }
                  )

                  return (
                    <tr
                      key={product.id}
                      className="hover:bg-[#faf9f7]/70 transition-colors group"
                    >
                      {/* Name & Brand */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-11 h-11 rounded-lg bg-[#f4f2ee] border border-[#e5e2dc] shrink-0 overflow-hidden relative flex items-center justify-center text-[#99948a]">
                            {primaryImg?.image_url ? (
                              <Image
                                src={primaryImg.image_url}
                                alt={primaryImg.alt_text || product.name}
                                fill
                                sizes="44px"
                                className="object-cover"
                              />
                            ) : (
                              <Package size={18} />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-serif text-sm font-medium text-[#171716] truncate">
                                {product.name}
                              </span>
                              {product.is_featured && (
                                <span title="Mis en avant sur l'accueil">
                                  <Sparkles
                                    size={12}
                                    className="text-[#a78e6e] shrink-0"
                                  />
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-[#706e68] truncate">
                              {product.brand}
                            </p>
                            <p className="text-[10px] text-[#99948a] font-mono truncate">
                              /{product.slug}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Product Type & Category */}
                      <td className="py-3.5 px-4">
                        <div className="space-y-1">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[10px] font-medium uppercase tracking-wider ${
                              product.product_type === "decant"
                                ? "bg-[#f5f2ec] text-[#6d665b] border border-[#e5e1d7]"
                                : "bg-[#edeae3] text-[#171716] border border-[#dedad1]"
                            }`}
                          >
                            {product.product_type === "decant"
                              ? "Décant"
                              : "Flacon Complet"}
                          </span>
                          <p className="text-[11px] text-[#706e68]">
                            {product.category || "Standard"}
                            {product.fragrance_family && (
                              <span className="text-[#99948a]">
                                {" "}
                                · {product.fragrance_family}
                              </span>
                            )}
                          </p>
                        </div>
                      </td>

                      {/* Variants & Stock */}
                      <td className="py-3.5 px-4">
                        {sortedVariants.length > 0 ? (
                          <div className="space-y-1">
                            <div className="flex flex-wrap gap-1">
                              {sortedVariants.map((v) => (
                                <span
                                  key={v.id}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#f7f6f3] border border-[#eae8e3] text-[11px] text-[#403e39]"
                                >
                                  <strong>{v.size_ml} ml</strong>
                                  <span className="text-[#99948a]">·</span>
                                  <span>{v.price} DH</span>
                                </span>
                              ))}
                            </div>
                            <p className="text-[10px] text-[#8c8982]">
                              Stock total:{" "}
                              {sortedVariants.reduce(
                                (acc, cur) => acc + (cur.stock_quantity || 0),
                                0
                              )}{" "}
                              unités
                            </p>
                          </div>
                        ) : (
                          <span className="text-[11px] text-[#99948a] italic">
                            Aucun format défini
                          </span>
                        )}
                      </td>

                      {/* Active Status */}
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-medium ${
                            product.is_active
                              ? "bg-[#ecfdf5] text-[#065f46] border border-[#a7f3d0]"
                              : "bg-[#f3f4f6] text-[#6b7280] border border-[#e5e7eb]"
                          }`}
                        >
                          {product.is_active ? (
                            <>
                              <CheckCircle2 size={11} className="text-[#059669]" />
                              <span>Actif</span>
                            </>
                          ) : (
                            <>
                              <XCircle size={11} className="text-[#9ca3af]" />
                              <span>Inactif</span>
                            </>
                          )}
                        </span>
                      </td>

                      {/* Date */}
                      <td className="py-3.5 px-4 text-[#706e68] text-[11px]">
                        {dateStr}
                      </td>

                      {/* Storefront Link */}
                      <td className="py-3.5 px-4 text-right">
                        <Link
                          href={`/parfums/${product.slug}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[#8c8982] hover:text-[#171716] transition-colors p-1"
                          title="Voir la page produit sur la boutique"
                          aria-label={`Voir ${product.name} sur la boutique`}
                        >
                          <ExternalLink size={14} />
                        </Link>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Table Footer Summary */}
        {!loading && filteredProducts.length > 0 && (
          <div className="px-5 py-3.5 bg-[#faf9f7] border-t border-[#eae7e1] flex items-center justify-between text-xs text-[#706e68]">
            <span>
              Affichage de{" "}
              <strong className="text-[#171716]">
                {filteredProducts.length}
              </strong>{" "}
              parfum{filteredProducts.length > 1 ? "s" : ""}
            </span>
            <span className="text-[11px] text-[#99948a]">
              Synchronisé en direct avec Supabase
            </span>
          </div>
        )}
      </div>
    </div>
  )
}
