"use client"

import { useEffect, useMemo, useState } from "react"
import { Plus, Trash2, Sparkles } from "lucide-react"
import { createBrowserClient } from "@/lib/supabase/client"
import { formatPrice } from "@/lib/products"
import { SelectField, type SelectOption } from "@/components/ui/select-field"

export interface PackComponentDraft {
  component_variant_id: string
  quantity: number
}

interface CatalogVariantOption {
  id: string
  productId: string
  productName: string
  brand: string
  sizeMl: number
  price: number
  stockQuantity: number
}

interface PackBuilderProps {
  items: PackComponentDraft[]
  onChange: (items: PackComponentDraft[]) => void
  packPrice: number | ""
  onPackPriceChange: (price: number | "") => void
  onTotalMlChange?: (totalMl: number) => void
  excludeProductId?: string
}

export function PackBuilder({
  items,
  onChange,
  packPrice,
  onPackPriceChange,
  onTotalMlChange,
  excludeProductId,
}: PackBuilderProps) {
  const [variants, setVariants] = useState<CatalogVariantOption[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const supabase = useMemo(() => createBrowserClient(), [])

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      setLoadError(null)
      try {
        const { data, error } = await supabase
          .from("products")
          .select(
            `
            id,
            name,
            brand,
            product_type,
            category,
            product_variants (
              id,
              size_ml,
              price,
              stock_quantity
            )
          `
          )
          .order("name", { ascending: true })

        if (!active) return
        if (error) {
          setLoadError(error.message)
          return
        }
        if (!Array.isArray(data)) return

        const flattened: CatalogVariantOption[] = []
        for (const p of data as any[]) {
          if (excludeProductId && p.id === excludeProductId) continue
          if (
            p.product_type === "pack" ||
            (typeof p.category === "string" &&
              p.category.toLowerCase().trim() === "packs")
          ) {
            continue
          }
          const pVariants = Array.isArray(p.product_variants)
            ? p.product_variants
            : []
          const sorted = [...pVariants].sort(
            (a: any, b: any) => (a.size_ml || 0) - (b.size_ml || 0)
          )
          for (const v of sorted) {
            flattened.push({
              id: String(v.id),
              productId: String(p.id),
              productName: String(p.name),
              brand: String(p.brand || ""),
              sizeMl: Number(v.size_ml) || 0,
              price: Number(v.price) || 0,
              stockQuantity: Number(v.stock_quantity) || 0,
            })
          }
        }
        setVariants(flattened)
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    return () => {
      active = false
    }
  }, [excludeProductId, supabase])

  const variantOptions: SelectOption[] = useMemo(
    () =>
      variants.map((v) => ({
        value: v.id,
        label: `${v.productName} · ${v.sizeMl} ML (${formatPrice(v.price)} · stock ${v.stockQuantity})`,
      })),
    [variants]
  )

  const handleAddComponent = () => {
    if (variants.length === 0) return
    const usedIds = new Set(items.map((i) => i.component_variant_id))
    const nextVariant = variants.find((v) => !usedIds.has(v.id)) || variants[0]
    onChange([...items, { component_variant_id: nextVariant.id, quantity: 1 }])
  }

  const handleUpdate = (
    index: number,
    patch: Partial<PackComponentDraft>
  ) => {
    onChange(
      items.map((item, idx) => (idx === index ? { ...item, ...patch } : item))
    )
  }

  const handleRemove = (index: number) => {
    onChange(items.filter((_, idx) => idx !== index))
  }

  const combinedPrice = useMemo(() => {
    return items.reduce((sum, item) => {
      const match = variants.find((v) => v.id === item.component_variant_id)
      return sum + (match?.price || 0) * Math.max(1, item.quantity || 1)
    }, 0)
  }, [items, variants])

  const totalMl = useMemo(() => {
    return items.reduce((sum, item) => {
      const match = variants.find((v) => v.id === item.component_variant_id)
      return sum + (match?.sizeMl || 0) * Math.max(1, item.quantity || 1)
    }, 0)
  }, [items, variants])

  useEffect(() => {
    onTotalMlChange?.(totalMl)
  }, [totalMl, onTotalMlChange])

  return (
    <section className="bg-white rounded-xl border border-[#eae7e1] p-6 space-y-4 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#f2f0eb] pb-3">
        <div className="flex items-center gap-2">
          <Sparkles size={17} className="text-[#a78e6e]" />
          <div>
            <h2 className="font-serif text-lg text-[#171716]">
              Contenu du pack
            </h2>
            <p className="text-[11px] text-[#8c8982]">
              Sélectionnez les parfums et formats inclus (le stock de chaque parfum sera déduit automatiquement).
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleAddComponent}
          disabled={loading || variants.length === 0}
          className="px-3 py-1.5 rounded-lg border border-[#dfddd7] bg-[#faf9f7] hover:bg-[#f2efe9] text-xs font-medium text-[#171716] flex items-center gap-1.5 disabled:opacity-50 cursor-pointer shrink-0"
        >
          <Plus size={14} /> Ajouter un parfum au pack
        </button>
      </div>

      {loading ? (
        <div className="p-4 text-center text-xs text-[#706e68] bg-[#faf9f7] rounded-lg border border-[#eae7e1]">
          Chargement des parfums disponibles...
        </div>
      ) : loadError ? (
        <div className="p-4 text-center text-xs text-[#991b1b] bg-[#fef2f2] rounded-lg border border-[#fecaca]">
          Erreur lors du chargement des parfums : {loadError}
        </div>
      ) : variants.length === 0 ? (
        <div className="p-4 text-center text-xs text-[#8c8982] bg-[#faf9f7] rounded-lg border border-dashed border-[#dfddd7]">
          Aucun parfum avec variante disponible trouvé dans le catalogue.
        </div>
      ) : items.length === 0 ? (
        <div className="p-4 text-center text-xs text-[#8c8982] bg-[#faf9f7] rounded-lg border border-dashed border-[#dfddd7]">
          Aucun parfum ajouté au pack pour le moment. Cliquez sur « Ajouter un parfum au pack ».
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((item, idx) => (
            <div
              key={idx}
              className="grid grid-cols-12 gap-2 items-center p-2.5 rounded-lg bg-[#faf9f7] border border-[#eae7e1]"
            >
              <div className="col-span-9">
                <SelectField
                  size="sm"
                  value={item.component_variant_id}
                  onValueChange={(value) =>
                    handleUpdate(idx, { component_variant_id: value })
                  }
                  options={variantOptions}
                  label="Parfum & format"
                  placeholder="Choisir un parfum"
                  triggerClassName="w-full"
                />
              </div>

              <div className="col-span-2">
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={item.quantity}
                  onChange={(e) =>
                    handleUpdate(idx, {
                      quantity: Math.max(
                        1,
                        Math.min(20, Number(e.target.value) || 1)
                      ),
                    })
                  }
                  aria-label="Quantité dans le pack"
                  className="w-full h-8 px-2 rounded-lg border border-[#dfddd7] bg-white text-xs text-center text-[#171716]"
                />
              </div>

              <button
                type="button"
                onClick={() => handleRemove(idx)}
                className="col-span-1 p-1.5 text-[#b91c1c] hover:bg-[#fef2f2] rounded-lg flex justify-center cursor-pointer"
                title="Retirer du pack"
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-[#f2f0eb]">
            <div className="flex items-center gap-4 text-xs text-[#706e68]">
              <span>
                Contenance totale :{" "}
                <strong className="text-[#171716]">{totalMl} ML</strong>
              </span>
              <span>
                Valeur séparée :{" "}
                <strong className="text-[#171716]">
                  {formatPrice(combinedPrice)}
                </strong>
              </span>
            </div>

            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-[#171716] whitespace-nowrap">
                Prix du pack (DH) <span className="text-[#b91c1c]">*</span>
              </label>
              <input
                type="number"
                min="1"
                step="0.01"
                required
                value={packPrice}
                onChange={(e) => {
                  const raw = e.target.value
                  onPackPriceChange(raw === "" ? "" : Number(raw))
                }}
                placeholder="Ex: 140"
                className="w-32 px-3 py-2 rounded-lg border border-[#dfddd7] bg-white text-xs font-semibold text-[#171716] focus:outline-none focus:border-[#171716]"
              />
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
