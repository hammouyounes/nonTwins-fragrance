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
  Pencil,
  Trash2,
  Loader2,
  AlertTriangle,
  Check,
} from "lucide-react"
import { createBrowserClient } from "@/lib/supabase/client"
import { toast } from "sonner"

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
  pack_stock?: number | null
}

export interface ToggleConfirmation {
  type: "availability" | "status"
  product: ProductRecord
  nextValue: boolean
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

  // Delete modal state
  const [productToDelete, setProductToDelete] = useState<ProductRecord | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  // Toggle verification modal state (Yes / No)
  const [toggleConfirm, setToggleConfirm] = useState<ToggleConfirmation | null>(null)
  const [confirmingToggle, setConfirmingToggle] = useState(false)

  // Status toggle loading state
  const [togglingId, setTogglingId] = useState<string | null>(null)
  const [togglingAvailabilityId, setTogglingAvailabilityId] = useState<string | null>(null)

  const supabase = createBrowserClient()

  // Open verification dialog for availability change
  const requestToggleAvailability = (product: ProductRecord) => {
    const currentlyAvailable = (product.product_variants || []).some((v) => v.is_available)
    setToggleConfirm({
      type: "availability",
      product,
      nextValue: !currentlyAvailable,
    })
  }

  // Open verification dialog for status change
  const requestToggleStatus = (product: ProductRecord) => {
    setToggleConfirm({
      type: "status",
      product,
      nextValue: !product.is_active,
    })
  }

  // Execute confirmed availability toggle
  const handleToggleAvailability = async (product: ProductRecord, newAvailability: boolean) => {
    setTogglingAvailabilityId(product.id)

    // Optimistic UI update
    setProducts((prev) =>
      prev.map((p) => {
        if (p.id !== product.id) return p
        return {
          ...p,
          product_variants: (p.product_variants || []).map((v) => ({
            ...v,
            is_available: newAvailability,
          })),
        }
      })
    )

    try {
      const { error: updateError } = await supabase
        .from("product_variants")
        .update({
          is_available: newAvailability,
          updated_at: new Date().toISOString(),
        })
        .eq("product_id", product.id)

      if (updateError) throw updateError

      // If a perfume is marked out of stock, also mark any packs containing it as out of stock.
      // When marked back in stock, packs remain out of stock until enabled manually.
      if (!newAvailability && product.product_type !== "pack") {
        const variantIds = (product.product_variants || [])
          .map((v) => v.id)
          .filter(Boolean)

        if (variantIds.length > 0) {
          const { data: affectedPackRows } = await supabase
            .from("pack_items")
            .select("pack_product_id")
            .in("component_variant_id", variantIds)

          const affectedPackIds = Array.from(
            new Set(
              (affectedPackRows || []).map((r: any) => String(r.pack_product_id))
            )
          )

          if (affectedPackIds.length > 0) {
            await supabase
              .from("product_variants")
              .update({
                is_available: false,
                updated_at: new Date().toISOString(),
              })
              .in("product_id", affectedPackIds)
          }
        }
      }

      // Reload all products from DB so pack statuses and stock reflect the change
      await fetchProducts()

      if (newAvailability) {
        toast.success(`« ${product.name} » est maintenant disponible en stock`)
      } else {
        toast.info(`« ${product.name} » a été marqué en rupture de stock`)
      }
    } catch (err: any) {
      // Revert on failure
      setProducts((prev) =>
        prev.map((p) => (p.id === product.id ? product : p))
      )
      toast.error("Erreur lors de la modification de la disponibilité : " + (err?.message || "Erreur"))
    } finally {
      setTogglingAvailabilityId(null)
    }
  }

  // Execute confirmed active status toggle
  const handleToggleStatus = async (product: ProductRecord, newStatus: boolean) => {
    setTogglingId(product.id)

    // Optimistic UI update
    setProducts((prev) =>
      prev.map((p) => (p.id === product.id ? { ...p, is_active: newStatus } : p))
    )

    try {
      const { error: updateError } = await supabase
        .from("products")
        .update({ is_active: newStatus, updated_at: new Date().toISOString() })
        .eq("id", product.id)

      if (updateError) throw updateError

      if (newStatus) {
        toast.success(`« ${product.name} » est désormais visible sur la vitrine`)
      } else {
        toast.info(`« ${product.name} » a été masqué de la vitrine`)
      }
    } catch (err: any) {
      // Revert on failure
      setProducts((prev) =>
        prev.map((p) => (p.id === product.id ? { ...p, is_active: product.is_active } : p))
      )
      toast.error("Erreur lors de la mise à jour du statut : " + (err?.message || "Erreur"))
    } finally {
      setTogglingId(null)
    }
  }

  // Execute whatever toggle was verified by user clicking "Oui, confirmer"
  const executeToggleConfirm = async () => {
    if (!toggleConfirm) return
    setConfirmingToggle(true)
    try {
      if (toggleConfirm.type === "availability") {
        await handleToggleAvailability(toggleConfirm.product, toggleConfirm.nextValue)
      } else {
        await handleToggleStatus(toggleConfirm.product, toggleConfirm.nextValue)
      }
      setToggleConfirm(null)
    } catch (err: any) {
      toast.error("Erreur lors de la modification : " + (err?.message || "Erreur"))
    } finally {
      setConfirmingToggle(false)
    }
  }

  // Delete product and sub-records
  const handleDeleteProduct = async () => {
    if (!productToDelete) return
    const deletedName = productToDelete.name
    setDeleting(true)
    setDeleteError(null)

    try {
      // 1. Delete associated images
      await supabase.from("product_images").delete().eq("product_id", productToDelete.id)

      // 2. Delete associated variants
      await supabase.from("product_variants").delete().eq("product_id", productToDelete.id)

      // 3. Delete product record
      const { error: delError } = await supabase
        .from("products")
        .delete()
        .eq("id", productToDelete.id)

      if (delError) {
        throw new Error(delError.message)
      }

      // Remove from local state
      setProducts((prev) => prev.filter((p) => p.id !== productToDelete.id))
      setProductToDelete(null)
      toast.success(`Le parfum « ${deletedName} » a été supprimé avec succès`)
    } catch (err: any) {
      const msg = err?.message || "Une erreur est survenue lors de la suppression."
      setDeleteError(msg)
      toast.error(msg)
    } finally {
      setDeleting(false)
    }
  }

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

      const rawProducts: ProductRecord[] = data || []
      const packIds = rawProducts
        .filter((p) => p.product_type === "pack" || p.category === "Packs")
        .map((p) => p.id)

      if (packIds.length > 0) {
        try {
          const { data: packRows } = await supabase
            .from("pack_items")
            .select(
              `
              pack_product_id,
              quantity,
              product_variants (
                stock_quantity,
                is_available
              )
            `
            )
            .in("pack_product_id", packIds)

          if (Array.isArray(packRows)) {
            const packStockMap = new Map<string, number>()
            for (const row of packRows as any[]) {
              const packId = String(row.pack_product_id)
              const qty = Math.max(1, Number(row.quantity) || 1)
              const comp = row.product_variants
              const availableUnits =
                comp && comp.is_available
                  ? Math.floor((Number(comp.stock_quantity) || 0) / qty)
                  : 0
              const prev = packStockMap.get(packId)
              packStockMap.set(
                packId,
                prev === undefined ? availableUnits : Math.min(prev, availableUnits)
              )
            }
            for (const p of rawProducts) {
              if (packStockMap.has(p.id)) {
                p.pack_stock = packStockMap.get(p.id) ?? null
              }
            }
          }
        } catch {
          // Ignore if pack_items table is not migrated yet
        }
      }

      setProducts(rawProducts)
      if (isManualRefresh) {
        toast.success("Catalogue actualisé avec succès")
      }
    } catch (err: any) {
      const errMsg = err?.message ||
        "Impossible de charger les produits. Veuillez vérifier votre connexion Supabase."
      setError(errMsg)
      if (isManualRefresh) {
        toast.error("Échec du rafraîchissement : " + errMsg)
      }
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

      // Status & Availability filter
      const hasAvailableVariant = (p.product_variants || []).some((v) => v.is_available)
      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "active" && p.is_active) ||
        (statusFilter === "inactive" && !p.is_active) ||
        (statusFilter === "available" && hasAvailableVariant) ||
        (statusFilter === "out_of_stock" && !hasAvailableVariant) ||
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
            <Plus size={15} className="text-white" />
            <span className="text-white">Ajouter un parfum</span>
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
            <option value="pack">Packs</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-[#dfddd7] bg-white text-xs text-[#171716] focus:outline-none focus:border-[#171716]"
            aria-label="Filtrer par statut"
          >
            <option value="all">Tous les statuts</option>
            <option value="available">Disponibles (En stock)</option>
            <option value="out_of_stock">Rupture de stock</option>
            <option value="active">Publiés en boutique</option>
            <option value="inactive">Masqués / Hors-ligne</option>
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
                <Plus size={14} className="text-white" />
                <span className="text-white">Ajouter un premier parfum</span>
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
                    Formats & Prix
                  </th>
                  <th scope="col" className="py-3.5 px-4 text-center">
                    Disponibilité
                  </th>
                  <th scope="col" className="py-3.5 px-4 text-center">
                    Vitrine
                  </th>
                  <th scope="col" className="py-3.5 px-4">
                    Date
                  </th>
                  <th scope="col" className="py-3.5 px-4 text-right">
                    Actions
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

                  // Availability check across variants (and component stock for packs)
                  const isAvailable =
                    sortedVariants.some((v) => v.is_available) &&
                    (product.product_type !== "pack" ||
                      product.pack_stock === undefined ||
                      product.pack_stock === null ||
                      product.pack_stock > 0)
                  const isTogglingAvailability = togglingAvailabilityId === product.id
                  const isToggling = togglingId === product.id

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
                            className={`inline-block px-2 py-0.5 rounded text-[10px] font-medium uppercase tracking-wider ${product.product_type === "pack"
                              ? "bg-[#faf6ee] text-[#8a7250] border border-[#e9dec7]"
                              : product.product_type === "decant"
                                ? "bg-[#f5f2ec] text-[#6d665b] border border-[#e5e1d7]"
                                : "bg-[#edeae3] text-[#171716] border border-[#dedad1]"
                              }`}
                          >
                            {product.product_type === "pack"
                              ? "Pack"
                              : product.product_type === "decant"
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
                              {product.product_type === "pack" ? (
                                typeof product.pack_stock === "number" ? (
                                  <>Stock pack: {product.pack_stock} unités</>
                                ) : (
                                  <>Stock selon composants</>
                                )
                              ) : (
                                <>
                                  Stock total:{" "}
                                  {sortedVariants.reduce(
                                    (acc, cur) => acc + (cur.stock_quantity || 0),
                                    0
                                  )}{" "}
                                  unités
                                </>
                              )}
                            </p>
                          </div>
                        ) : (
                          <span className="text-[11px] text-[#99948a] italic">
                            Aucun format défini
                          </span>
                        )}
                      </td>

                      {/* Availability (In Stock Toggle) */}
                      <td className="py-3.5 px-4 text-center">
                        {sortedVariants.length > 0 ? (
                          <button
                            type="button"
                            role="switch"
                            aria-checked={isAvailable}
                            disabled={isTogglingAvailability}
                            onClick={() => requestToggleAvailability(product)}
                            title={
                              isAvailable
                                ? "En stock — Cliquez pour marquer en rupture"
                                : "En rupture — Cliquez pour marquer disponible en stock"
                            }
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-medium transition-all cursor-pointer ${isAvailable
                              ? "bg-[#ecfdf5] text-[#065f46] border border-[#a7f3d0] hover:bg-[#d1fae5]"
                              : "bg-[#fef2f2] text-[#991b1b] border border-[#fecaca] hover:bg-[#fee2e2]"
                              } ${isTogglingAvailability ? "opacity-50 pointer-events-none" : ""
                              }`}
                          >
                            <span
                              className={`relative inline-flex h-3.5 w-6 shrink-0 items-center rounded-full transition-colors duration-200 ease-in-out ${isAvailable ? "bg-[#059669]" : "bg-[#d1d5db]"
                                }`}
                            >
                              <span
                                className={`inline-block h-2.5 w-2.5 transform rounded-full bg-white shadow-xs transition duration-200 ease-in-out ${isAvailable ? "translate-x-3" : "translate-x-0.5"
                                  }`}
                              />
                            </span>
                            <span>
                              {isTogglingAvailability ? (
                                <Loader2 size={10} className="animate-spin inline" />
                              ) : isAvailable ? (
                                "En stock"
                              ) : (
                                "Rupture"
                              )}
                            </span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-[#99948a] italic">—</span>
                        )}
                      </td>

                      {/* Vitrine / Statut (Clickable Toggle) */}
                      <td className="py-3.5 px-4 text-center">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={product.is_active}
                          onClick={() => requestToggleStatus(product)}
                          disabled={isToggling}
                          title={
                            product.is_active
                              ? "Publié sur la boutique — Cliquez pour masquer"
                              : "Masqué — Cliquez pour publier sur la boutique"
                          }
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-medium transition-all cursor-pointer ${product.is_active
                            ? "bg-[#faf8f5] text-[#171716] border border-[#dfddd7] hover:bg-[#f2efe9]"
                            : "bg-[#f3f4f6] text-[#6b7280] border border-[#e5e7eb] hover:bg-[#e5e7eb]"
                            } ${isToggling ? "opacity-50 pointer-events-none" : ""}`}
                        >
                          <span
                            className={`relative inline-flex h-3.5 w-6 shrink-0 items-center rounded-full transition-colors duration-200 ease-in-out ${product.is_active ? "bg-[#171716]" : "bg-[#d1d5db]"
                              }`}
                          >
                            <span
                              className={`inline-block h-2.5 w-2.5 transform rounded-full bg-white shadow-xs transition duration-200 ease-in-out ${product.is_active ? "translate-x-3" : "translate-x-0.5"
                                }`}
                            />
                          </span>
                          <span>
                            {isToggling ? (
                              <Loader2 size={10} className="animate-spin inline" />
                            ) : product.is_active ? (
                              "Publié"
                            ) : (
                              "Masqué"
                            )}
                          </span>
                        </button>
                      </td>

                      {/* Date */}
                      <td className="py-3.5 px-4 text-[#706e68] text-[11px]">
                        {dateStr}
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* View on Store */}
                          <Link
                            href={`/parfums/${product.slug}`}
                            target="_blank"
                            rel="noreferrer"
                            className="p-2 rounded-lg text-[#8c8982] hover:text-[#171716] hover:bg-[#eae8e3] transition-colors cursor-pointer inline-flex items-center justify-center"
                            title="Voir la page produit sur la boutique"
                            aria-label={`Voir ${product.name} sur la boutique`}
                          >
                            <ExternalLink size={18} />
                          </Link>

                          {/* Edit Product */}
                          <Link
                            href={`/admin/products/${product.id}/edit`}
                            className="p-2 rounded-lg text-[#8c8982] hover:text-[#a78e6e] hover:bg-[#faf6ee] transition-colors cursor-pointer inline-flex items-center justify-center"
                            title="Modifier ce parfum"
                            aria-label={`Modifier ${product.name}`}
                          >
                            <Pencil size={18} />
                          </Link>

                          {/* Delete Product */}
                          <button
                            type="button"
                            onClick={() => setProductToDelete(product)}
                            className="p-2 rounded-lg text-[#8c8982] hover:text-[#b91c1c] hover:bg-[#fee2e2]/60 transition-colors cursor-pointer inline-flex items-center justify-center"
                            title="Supprimer ce parfum"
                            aria-label={`Supprimer ${product.name}`}
                          >
                            <Trash2 size={18} />
                          </button>
                        </div>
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

      {/* DELETE CONFIRMATION MODAL */}
      {productToDelete && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#eae7e1] shadow-2xl max-w-md w-full p-6 space-y-5 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-full bg-[#fee2e2] text-[#b91c1c] flex items-center justify-center shrink-0">
                <AlertTriangle size={20} />
              </div>
              <div className="space-y-1">
                <h3 className="font-serif text-lg font-medium text-[#171716]">
                  Supprimer ce parfum ?
                </h3>
                <p className="text-xs text-[#706e68] leading-relaxed">
                  Cette action est irréversible. Le parfum{" "}
                  <strong className="text-[#171716]">
                    « {productToDelete.name} »
                  </strong>{" "}
                  ({productToDelete.brand}) ainsi que toutes ses variantes et
                  photos associées seront définitivement supprimés.
                </p>
              </div>
            </div>

            {/* Error in modal if any */}
            {deleteError && (
              <div className="p-3 bg-[#fee2e2]/70 border border-[#fecaca] rounded-lg text-xs text-[#b91c1c] flex items-center gap-2">
                <AlertCircle size={14} className="shrink-0" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#f2f0eb]">
              <button
                type="button"
                disabled={deleting}
                onClick={() => {
                  setProductToDelete(null)
                  setDeleteError(null)
                }}
                className="px-4 py-2 text-xs font-medium text-[#55534e] hover:text-[#171716] border border-[#dfddd7] rounded-lg hover:bg-[#faf9f7] transition-colors disabled:opacity-50 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteProduct}
                className="px-4 py-2 rounded-lg bg-[#b91c1c] hover:bg-[#991b1b] text-white text-xs font-medium flex items-center gap-1.5 transition-colors shadow-xs disabled:opacity-50 cursor-pointer"
              >
                {deleting ? (
                  <>
                    <Loader2 size={13} className="animate-spin text-white" />
                    <span className="text-white">Suppression...</span>
                  </>
                ) : (
                  <>
                    <Trash2 size={13} className="text-white" />
                    <span className="text-white">Confirmer la suppression</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TOGGLE CONFIRMATION MODAL (YES / NO) */}
      {toggleConfirm && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#eae7e1] shadow-2xl max-w-md w-full p-6 space-y-5 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-start gap-3.5">
              <div
                className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${toggleConfirm.type === "availability"
                  ? toggleConfirm.nextValue
                    ? "bg-[#ecfdf5] text-[#059669]"
                    : "bg-[#fef2f2] text-[#b91c1c]"
                  : toggleConfirm.nextValue
                    ? "bg-[#f5f2ec] text-[#171716]"
                    : "bg-[#f3f4f6] text-[#706e68]"
                  }`}
              >
                {toggleConfirm.type === "availability" ? (
                  toggleConfirm.nextValue ? (
                    <CheckCircle2 size={20} />
                  ) : (
                    <AlertTriangle size={20} />
                  )
                ) : toggleConfirm.nextValue ? (
                  <Sparkles size={20} />
                ) : (
                  <AlertCircle size={20} />
                )}
              </div>

              <div className="space-y-1">
                <h3 className="font-serif text-lg font-medium text-[#171716]">
                  {toggleConfirm.type === "availability"
                    ? toggleConfirm.nextValue
                      ? "Remettre en stock ?"
                      : "Marquer en rupture de stock ?"
                    : toggleConfirm.nextValue
                      ? "Publier sur la vitrine ?"
                      : "Masquer de la vitrine ?"}
                </h3>

                <p className="text-xs text-[#706e68] leading-relaxed">
                  {toggleConfirm.type === "availability" ? (
                    toggleConfirm.nextValue ? (
                      <>
                        Confirmez-vous la remise en stock du parfum{" "}
                        <strong className="text-[#171716]">
                          « {toggleConfirm.product.name} »
                        </strong>{" "}
                        ({toggleConfirm.product.brand}) ? Il sera immédiatement disponible à la commande sur la vitrine.
                      </>
                    ) : (
                      <>
                        Confirmez-vous la mise en rupture de stock du parfum{" "}
                        <strong className="text-[#171716]">
                          « {toggleConfirm.product.name} »
                        </strong>{" "}
                        ({toggleConfirm.product.brand}) ? Il sera affiché comme « Rupture de stock » et les commandes seront bloquées.
                      </>
                    )
                  ) : toggleConfirm.nextValue ? (
                    <>
                      Confirmez-vous la publication du parfum{" "}
                      <strong className="text-[#171716]">
                        « {toggleConfirm.product.name} »
                      </strong>{" "}
                      sur la vitrine ? Il sera immédiatement visible par tous vos clients.
                    </>
                  ) : (
                    <>
                      Confirmez-vous le masquage du parfum{" "}
                      <strong className="text-[#171716]">
                        « {toggleConfirm.product.name} »
                      </strong>{" "}
                      ? Il ne sera plus visible sur le site public ni accessible via son lien.
                    </>
                  )}
                </p>
              </div>
            </div>

            {/* Action buttons: Non (Annuler) / Oui (Confirmer) */}
            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#f2f0eb]">
              <button
                type="button"
                disabled={confirmingToggle}
                onClick={() => setToggleConfirm(null)}
                className="px-4 py-2 text-xs font-medium text-[#55534e] hover:text-[#171716] border border-[#dfddd7] rounded-lg hover:bg-[#faf9f7] transition-colors disabled:opacity-50 cursor-pointer"
              >
                Non, annuler
              </button>

              <button
                type="button"
                disabled={confirmingToggle}
                onClick={executeToggleConfirm}
                className={`px-4 py-2 rounded-lg text-white text-xs font-medium flex items-center gap-1.5 transition-colors shadow-xs disabled:opacity-50 cursor-pointer ${toggleConfirm.type === "availability" && !toggleConfirm.nextValue
                  ? "bg-[#b91c1c] hover:bg-[#991b1b]"
                  : "bg-[#171716] hover:bg-[#2b2a27]"
                  }`}
              >
                {confirmingToggle ? (
                  <>
                    <Loader2 size={13} className="animate-spin text-[#dfcaa7]" />
                    <span className="text-white">Mise à jour...</span>
                  </>
                ) : (
                  <>
                    <Check size={13} className="text-white" />
                    <span className="text-white">Oui, confirmer</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
