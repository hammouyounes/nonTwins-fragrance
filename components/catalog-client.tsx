"use client"

import { useEffect, useMemo, useState } from "react"
import { useSearchParams } from "next/navigation"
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
  const params = useSearchParams()
  const [query, setQuery] = useState("")
  const [brand, setBrand] = useState("Tous les créateurs")
  const [category, setCategory] = useState(() =>
    normalizeCategoryParam(params.get("categorie"))
  )
  const [availability, setAvailability] = useState("Tous les parfums")
  const [sort, setSort] = useState("featured")

  useEffect(() => {
    setCategory(normalizeCategoryParam(params.get("categorie")))
  }, [params])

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
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher un parfum ou une maison"
            aria-label="Rechercher un parfum ou une maison"
          />
        </label>

        <div className="filter-label">
          <SlidersHorizontal size={15} /> Filtrer par
        </div>

        <SelectField
          value={brand}
          onValueChange={setBrand}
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
          onValueChange={setCategory}
          options={CATEGORY_OPTIONS}
          label="Famille"
          ariaLabel="Filtrer par famille"
          triggerClassName="flex-1 min-w-[calc(50%-6px)] sm:flex-initial sm:min-w-[165px]"
        />

        <SelectField
          value={availability}
          onValueChange={setAvailability}
          options={AVAILABILITY_OPTIONS}
          label="Disponibilité"
          ariaLabel="Filtrer par disponibilité"
          triggerClassName="flex-1 min-w-[calc(50%-6px)] sm:flex-initial sm:min-w-[155px]"
        />

        <SelectField
          value={sort}
          onValueChange={setSort}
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
        <div className="product-grid">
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
            onClick={() => {
              setQuery("")
              setBrand("Tous les créateurs")
              setCategory("Toutes les familles")
              setAvailability("Tous les parfums")
            }}
          >
            Effacer les filtres
          </button>
        </div>
      )}
    </main>
  )
}
