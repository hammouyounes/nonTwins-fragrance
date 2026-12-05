"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { Search, SlidersHorizontal } from "lucide-react"
import type { Product } from "@/lib/products"
import { ProductCard } from "@/components/storefront"
import { SelectField, type SelectOption } from "@/components/ui/select-field"

const CATEGORY_OPTIONS: SelectOption[] = [
  { value: "Toutes les familles", label: "Toutes les familles" },
  { value: "Homme", label: "Homme" },
  { value: "Femme", label: "Femme" },
  { value: "Mixte", label: "Mixte" },
  { value: "Packs", label: "Packs" },
]

const AVAILABILITY_OPTIONS: SelectOption[] = [
  { value: "Tous les parfums", label: "Tous les parfums" },
  { value: "Disponibles", label: "Disponibles" },
  { value: "Épuisés", label: "Épuisés" },
]

const SORT_OPTIONS: SelectOption[] = [
  { value: "featured", label: "Notre sélection" },
  { value: "asc", label: "Prix croissant" },
  { value: "desc", label: "Prix décroissant" },
]

function normalizeCategoryParam(raw: string | null): string {
  if (!raw) return "Toutes les familles"
  const matched = CATEGORY_OPTIONS.find(
    (opt) => opt.value.toLowerCase() === raw.trim().toLowerCase()
  )
  return matched ? matched.value : raw.trim()
}

export function CatalogClient({
  initialProducts,
}: {
  initialProducts: Product[]
}) {
  const router = useRouter()
  const params = useSearchParams()
  const [query, setQuery] = useState(() => params.get("q") ?? "")
  const [brand, setBrand] = useState(
    () => params.get("createur") ?? "Tous les créateurs"
  )
  const [category, setCategory] = useState(() =>
    normalizeCategoryParam(params.get("categorie"))
  )
  const [availability, setAvailability] = useState(
    () => params.get("disponibilite") ?? "Tous les parfums"
  )
  const [sort, setSort] = useState(() => params.get("tri") ?? "featured")

  useEffect(() => {
    setQuery(params.get("q") ?? "")
    setBrand(params.get("createur") ?? "Tous les créateurs")
    setCategory(normalizeCategoryParam(params.get("categorie")))
    setAvailability(params.get("disponibilite") ?? "Tous les parfums")
    setSort(params.get("tri") ?? "featured")
  }, [params])

  const syncUrl = useCallback(
    (next: {
      query: string
      brand: string
      category: string
      availability: string
      sort: string
    }) => {
      const sp = new URLSearchParams()
      if (next.query.trim()) sp.set("q", next.query)
      if (next.brand !== "Tous les créateurs") sp.set("createur", next.brand)
      if (next.category !== "Toutes les familles") {
        sp.set("categorie", next.category)
      }
      if (next.availability !== "Tous les parfums") {
        sp.set("disponibilite", next.availability)
      }
      if (next.sort !== "featured") sp.set("tri", next.sort)

      const qs = sp.toString()
      const targetUrl = qs ? `/parfums?${qs}` : "/parfums"
      router.replace(targetUrl, { scroll: false })
    },
    [router]
  )

  const handleQueryChange = (val: string) => {
    setQuery(val)
    syncUrl({ query: val, brand, category, availability, sort })
  }

  const handleBrandChange = (val: string) => {
    setBrand(val)
    syncUrl({ query, brand: val, category, availability, sort })
  }

  const handleCategoryChange = (val: string) => {
    setCategory(val)
    syncUrl({ query, brand, category: val, availability, sort })
  }

  const handleAvailabilityChange = (val: string) => {
    setAvailability(val)
    syncUrl({ query, brand, category, availability: val, sort })
  }

  const handleSortChange = (val: string) => {
    setSort(val)
    syncUrl({ query, brand, category, availability, sort: val })
  }

  const handleClearFilters = () => {
    setQuery("")
    setBrand("Tous les créateurs")
    setCategory("Toutes les familles")
    setAvailability("Tous les parfums")
    setSort("featured")
    router.replace("/parfums", { scroll: false })
  }

  const brands = useMemo(() => {
    return Array.from(new Set(initialProducts.map((p) => p.brand).filter(Boolean)))
  }, [initialProducts])

  const filtered = useMemo(() => {
    return initialProducts
      .filter((p) => {
        const matchesQuery =
          !query ||
          `${p.name} ${p.brand} ${p.category || ""}`
            .toLowerCase()
            .includes(query.toLowerCase())

        const matchesBrand =
          brand === "Tous les créateurs" || p.brand === brand

        const matchesCategory =
          category === "Toutes les familles" ||
          (category.toLowerCase() === "packs"
            ? p.productType === "pack" || p.category?.toLowerCase() === "packs"
            : p.category?.toLowerCase() === category.toLowerCase())

        const hasAvailable = p.sizes.some((s) => s.available)
        const matchesAvailability =
          availability === "Tous les parfums" ||
          (availability === "Disponibles" ? hasAvailable : !hasAvailable)

        return (
          matchesQuery &&
          matchesBrand &&
          matchesCategory &&
          matchesAvailability
        )
      })
      .sort((a, b) => {
        if (sort === "asc") {
          const minA = Math.min(...a.sizes.map((s) => s.price))
          const minB = Math.min(...b.sizes.map((s) => s.price))
          return minA - minB
        }
        if (sort === "desc") {
          const maxA = Math.max(...a.sizes.map((s) => s.price))
          const maxB = Math.max(...b.sizes.map((s) => s.price))
          return maxB - maxA
        }
        // Default / featured
        return (
          Number(Boolean(b.featured || b.bestseller)) -
          Number(Boolean(a.featured || a.bestseller))
        )
      })
  }, [initialProducts, query, brand, category, availability, sort])

  return (
    <main className="catalog-page">
      <div className="catalog-title">
        <span className="eyebrow">La collection nonTwins</span>
        <h1>
          Nos <em>parfums.</em>
        </h1>
        <p>Des signatures iconiques, à découvrir à votre rythme.</p>
      </div>

      <div className="catalog-toolbar">
        <label className="search-field">
          <Search size={17} />
          <input
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            placeholder="Rechercher un parfum ou une maison"
            aria-label="Rechercher un parfum ou une maison"
          />
        </label>

        <div className="filter-label">
          <SlidersHorizontal size={15} /> Filtrer par
        </div>

        <SelectField
          value={brand}
          onValueChange={handleBrandChange}
          options={[
            { value: "Tous les créateurs", label: "Tous les créateurs" },
            ...brands.map((b) => ({ value: b, label: b })),
          ]}
          label="Créateur"
          ariaLabel="Filtrer par créateur"
          triggerClassName="flex-1 min-w-[calc(50%-6px)] sm:flex-initial sm:min-w-[165px]"
        />

        <SelectField
          value={category}
          onValueChange={handleCategoryChange}
          options={CATEGORY_OPTIONS}
          label="Famille"
          ariaLabel="Filtrer par famille"
          triggerClassName="flex-1 min-w-[calc(50%-6px)] sm:flex-initial sm:min-w-[165px]"
        />

        <SelectField
          value={availability}
          onValueChange={handleAvailabilityChange}
          options={AVAILABILITY_OPTIONS}
          label="Disponibilité"
          ariaLabel="Filtrer par disponibilité"
          triggerClassName="flex-1 min-w-[calc(50%-6px)] sm:flex-initial sm:min-w-[155px]"
        />

        <SelectField
          value={sort}
          onValueChange={handleSortChange}
          options={SORT_OPTIONS}
          label="Trier par"
          ariaLabel="Trier les parfums"
          triggerClassName="flex-1 min-w-[calc(50%-6px)] sm:flex-initial sm:min-w-[155px]"
        />
      </div>

      <div className="catalog-count">
        <span>
          {filtered.length} fragrance{filtered.length > 1 ? "s" : ""}
        </span>
        <span>Des formats de 10 et 20 ML</span>
      </div>

      {filtered.length > 0 ? (
        <div
          className="product-grid"
          onClickCapture={() => {
            if (typeof window !== "undefined") {
              sessionStorage.setItem(
                "nontwins_catalog_back_url",
                `${window.location.pathname}${window.location.search}`
              )
            }
          }}
        >
          {filtered.map((p, i) => (
            <ProductCard key={p.id} product={p} index={i} />
          ))}
        </div>
      ) : (
        <div className="empty-results">
          <h2>Aucun parfum trouvé.</h2>
          <p>Essayez un autre nom ou modifiez vos filtres.</p>
          <button
            className="text-link"
            onClick={handleClearFilters}
          >
            Effacer les filtres
          </button>
        </div>
      )}
    </main>
  )
}
