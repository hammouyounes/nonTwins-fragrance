"use client"

import { useMemo, useState } from "react"
import { useSearchParams } from "next/navigation"
import { Search, SlidersHorizontal } from "lucide-react"
import type { Product } from "@/lib/products"
import { ProductCard } from "@/components/storefront"

export function CatalogClient({
  initialProducts,
}: {
  initialProducts: Product[]
}) {
  const params = useSearchParams()
  const [query, setQuery] = useState("")
  const [brand, setBrand] = useState("Tous les créateurs")
  const [category, setCategory] = useState(
    params.get("categorie") ?? "Toutes les familles"
  )
  const [availability, setAvailability] = useState("Tous les parfums")
  const [sort, setSort] = useState("featured")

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
          p.category?.toLowerCase() === category.toLowerCase()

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

        <select
          value={brand}
          onChange={(e) => setBrand(e.target.value)}
          aria-label="Filtrer par créateur"
        >
          <option>Tous les créateurs</option>
          {brands.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>

        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          aria-label="Filtrer par famille"
        >
          <option>Toutes les familles</option>
          {["Homme", "Femme", "Mixte"].map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          value={availability}
          onChange={(e) => setAvailability(e.target.value)}
          aria-label="Filtrer par disponibilité"
        >
          <option>Tous les parfums</option>
          <option>Disponibles</option>
          <option>Épuisés</option>
        </select>

        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          aria-label="Trier les parfums"
        >
          <option value="featured">Notre sélection</option>
          <option value="asc">Prix croissant</option>
          <option value="desc">Prix décroissant</option>
        </select>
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
