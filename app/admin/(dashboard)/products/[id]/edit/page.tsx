"use client"

import { useState, useEffect, useRef } from "react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import {
  ArrowLeft,
  Package,
  Plus,
  Trash2,
  Check,
  AlertCircle,
  Loader2,
  Image as ImageIcon,
  Sparkles,
  Layers,
  UploadCloud,
  ExternalLink,
} from "lucide-react"
import { createBrowserClient } from "@/lib/supabase/client"
import { toast } from "sonner"
import { PackBuilder, type PackComponentDraft } from "@/components/admin/pack-builder"

interface VariantInput {
  id?: string
  size_ml: number | ""
  price: number | ""
  stock_quantity: number | ""
  is_available: boolean
}

interface ImageInput {
  id?: string
  image_url: string
  alt_text: string
  is_primary: boolean
}

function slugify(text: string): string {
  return text
    .toString()
    .toLowerCase()
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, "-")
    .replace(/[^\w\-]+/g, "")
    .replace(/\-\-+/g, "-")
    .replace(/^-+/, "")
    .replace(/-+$/, "")
}

export default function EditProductPage() {
  const router = useRouter()
  const params = useParams()
  const productId = params?.id as string

  const supabase = createBrowserClient()

  // Loading & fetch states
  const [initialLoading, setInitialLoading] = useState(true)
  const [fetchError, setFetchError] = useState<string | null>(null)

  // Track original sub-record IDs to delete removed ones on save
  const [originalVariantIds, setOriginalVariantIds] = useState<string[]>([])
  const [originalImageIds, setOriginalImageIds] = useState<string[]>([])

  // General info
  const [name, setName] = useState("")
  const [brand, setBrand] = useState("")
  const [slug, setSlug] = useState("")
  const [description, setDescription] = useState("")

  // Classification & status
  const [productType, setProductType] = useState<"decant" | "perfume_complet" | "pack">("decant")
  const [gender, setGender] = useState<"men" | "women" | "both">("both")
  const [category, setCategory] = useState("Mixte")
  const [packItems, setPackItems] = useState<PackComponentDraft[]>([])
  const [packPrice, setPackPrice] = useState<number | "">("")
  const [packTotalMl, setPackTotalMl] = useState<number>(20)
  const [fragranceFamily, setFragranceFamily] = useState("")
  const [isActive, setIsActive] = useState(true)
  const [isFeatured, setIsFeatured] = useState(false)

  // Variants
  const [variants, setVariants] = useState<VariantInput[]>([])

  // Images
  const [images, setImages] = useState<ImageInput[]>([])

  // UI state
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [uploadingImages, setUploadingImages] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Fetch product data on mount
  useEffect(() => {
    async function loadProduct() {
      if (!productId) return
      setInitialLoading(true)
      setFetchError(null)

      try {
        const { data, error: err } = await supabase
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
              is_primary,
              display_order
            )
          `)
          .eq("id", productId)
          .single()

        if (err || !data) {
          throw new Error(err?.message || "Parfum introuvable.")
        }

        setName(data.name || "")
        setBrand(data.brand || "")
        setSlug(data.slug || "")
        setDescription(data.description || "")
        setProductType((data.product_type as any) || "decant")
        setGender((data.gender as any) || "both")
        setCategory(data.category || "Mixte")
        setFragranceFamily(data.fragrance_family || "")
        setIsActive(Boolean(data.is_active))
        setIsFeatured(Boolean(data.is_featured))

        if (data.product_type === "pack" || data.category === "Packs") {
          const { data: existingPackItems } = await supabase
            .from("pack_items")
            .select("component_variant_id, quantity")
            .eq("pack_product_id", productId)
          if (Array.isArray(existingPackItems)) {
            setPackItems(
              existingPackItems.map((pi: any) => ({
                component_variant_id: String(pi.component_variant_id),
                quantity: Math.max(1, Number(pi.quantity) || 1),
              }))
            )
          }
        }

        // Variants
        const loadedVariants: VariantInput[] = (data.product_variants || [])
          .sort((a: any, b: any) => a.size_ml - b.size_ml)
          .map((v: any) => ({
            id: v.id,
            size_ml: v.size_ml,
            price: Number(v.price),
            stock_quantity: v.stock_quantity,
            is_available: Boolean(v.is_available),
          }))

        setVariants(
          loadedVariants.length > 0
            ? loadedVariants
            : [{ size_ml: 10, price: 80, stock_quantity: 25, is_available: true }]
        )
        setOriginalVariantIds(loadedVariants.map((v) => v.id!).filter(Boolean))
        if (data.product_type === "pack" || data.category === "Packs") {
          setPackPrice(loadedVariants[0]?.price ?? "")
        }

        // Images
        const loadedImages: ImageInput[] = (data.product_images || [])
          .sort((a: any, b: any) => (a.display_order ?? 0) - (b.display_order ?? 0))
          .map((img: any) => ({
            id: img.id,
            image_url: img.image_url,
            alt_text: img.alt_text || "",
            is_primary: Boolean(img.is_primary),
          }))

        setImages(loadedImages)
        setOriginalImageIds(loadedImages.map((img) => img.id!).filter(Boolean))
      } catch (err: any) {
        setFetchError(err?.message || "Erreur lors du chargement du parfum.")
      } finally {
        setInitialLoading(false)
      }
    }

    loadProduct()
  }, [productId, supabase])

  // Variant operations
  const addVariant = () => {
    const existingSizes = variants.map((v) => Number(v.size_ml))
    let nextSize = 10
    if (existingSizes.includes(10) && !existingSizes.includes(20)) nextSize = 20
    else if (existingSizes.includes(20) && !existingSizes.includes(50)) nextSize = 50
    else if (existingSizes.includes(50) && !existingSizes.includes(100)) nextSize = 100

    setVariants([
      ...variants,
      {
        size_ml: nextSize,
        price: 80,
        stock_quantity: 20,
        is_available: true,
      },
    ])
  }

  const updateVariant = (index: number, field: keyof VariantInput, value: any) => {
    const updated = [...variants]
    updated[index] = { ...updated[index], [field]: value }
    setVariants(updated)
  }

  const removeVariant = (index: number) => {
    if (variants.length <= 1) {
      setError("Un parfum doit comporter au moins une variante de format.")
      return
    }
    setVariants(variants.filter((_, i) => i !== index))
  }

  // Image operations
  const addImage = () => {
    setImages([
      ...images,
      {
        image_url: "",
        alt_text: `${name || "Parfum"} - ${brand || "nonTwins"}`,
        is_primary: images.length === 0,
      },
    ])
  }

  const updateImage = (index: number, field: keyof ImageInput, value: any) => {
    const updated = [...images]
    if (field === "is_primary" && value === true) {
      updated.forEach((img, i) => {
        img.is_primary = i === index
      })
    } else {
      updated[index] = { ...updated[index], [field]: value }
    }
    setImages(updated)
  }

  const removeImage = (index: number) => {
    const updated = images.filter((_, i) => i !== index)
    if (updated.length > 0 && !updated.some((img) => img.is_primary)) {
      updated[0].is_primary = true
    }
    setImages(updated)
  }

  // Upload images from computer
  const handleFileUpload = async (filesToUpload: FileList | File[]) => {
    if (!filesToUpload || filesToUpload.length === 0) return
    setUploadingImages(true)
    setUploadError(null)

    try {
      const formData = new FormData()
      Array.from(filesToUpload).forEach((file) => {
        formData.append("files", file)
      })

      const response = await fetch("/api/admin/upload", {
        method: "POST",
        body: formData,
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || "Erreur lors du téléversement.")
      }

      if (result.files && result.files.length > 0) {
        const newUploadedItems: ImageInput[] = result.files.map(
          (fileData: { url: string }, idx: number) => ({
            image_url: fileData.url,
            alt_text: `${name || "Parfum"} - ${brand || "nonTwins"}`,
            is_primary: images.length === 0 && idx === 0,
          })
        )

        const existingValid = images.filter((img) => Boolean(img.image_url.trim()))
        const combined = [...existingValid, ...newUploadedItems]

        if (!combined.some((img) => img.is_primary) && combined.length > 0) {
          combined[0].is_primary = true
        }

        setImages(combined)
        toast.success(`${newUploadedItems.length} image(s) téléversée(s) avec succès`)
      }
    } catch (err: any) {
      const msg = err?.message || "Impossible de téléverser les fichiers."
      setUploadError(msg)
      toast.error(msg)
    } finally {
      setUploadingImages(false)
      if (fileInputRef.current) {
        fileInputRef.current.value = ""
      }
    }
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(true)
  }

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFileUpload(e.dataTransfer.files)
    }
  }

  // Submit update
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    // 1. Validation
    if (!name.trim()) {
      const msg = "Le nom du parfum est requis."
      setError(msg)
      toast.error(msg)
      return
    }
    if (!brand.trim()) {
      const msg = "La marque de parfum est requise."
      setError(msg)
      toast.error(msg)
      return
    }

    const finalSlug = slug.trim() ? slugify(slug) : slugify(name)
    if (!finalSlug) {
      const msg = "Un slug valide est requis pour l'URL du produit."
      setError(msg)
      toast.error(msg)
      return
    }

    if (productType === "pack") {
      if (packItems.length === 0) {
        const msg = "Veuillez ajouter au moins un parfum dans le contenu du pack."
        setError(msg)
        toast.error(msg)
        return
      }
      if (packPrice === "" || Number(packPrice) <= 0 || isNaN(Number(packPrice))) {
        const msg = "Veuillez saisir un prix valide pour le pack (supérieur à 0 DH)."
        setError(msg)
        toast.error(msg)
        return
      }
    } else {
      if (variants.length === 0) {
        const msg = "Veuillez renseigner au moins une variante de format."
        setError(msg)
        toast.error(msg)
        return
      }

    // Validate variants constraints
    const sizesSet = new Set<number>()
    for (const v of variants) {
      const size = Number(v.size_ml)
      const price = Number(v.price)
      const stock = Number(v.stock_quantity)

      if (!size || size <= 0 || !Number.isInteger(size)) {
        const msg = "Chaque format doit être un nombre entier positif en ml (ex: 10, 20)."
        setError(msg)
        toast.error(msg)
        return
      }
      if (price < 0 || isNaN(price)) {
        const msg = "Le prix ne peut pas être négatif."
        setError(msg)
        toast.error(msg)
        return
      }
      if (stock < 0 || !Number.isInteger(stock) || isNaN(stock)) {
        const msg = "Le stock doit être un nombre entier supérieur ou égal à 0."
        setError(msg)
        toast.error(msg)
        return
      }
      if (sizesSet.has(size)) {
        const msg = `Format dupliqué : vous avez défini plusieurs variantes de ${size} ml.`
        setError(msg)
        toast.error(msg)
        return
      }
      sizesSet.add(size)
    }
    }
    const validImages = images
      .map((img) => ({
        ...img,
        image_url: img.image_url.trim(),
        alt_text: img.alt_text.trim() || `${name} - ${brand}`,
      }))
      .filter((img) => Boolean(img.image_url))

    if (validImages.length > 0 && !validImages.some((img) => img.is_primary)) {
      validImages[0].is_primary = true
    }

    setSubmitting(true)

    try {
      // 2. Slug check: Ensure unique among OTHER products
      let candidateSlug = finalSlug
      let counter = 1
      while (true) {
        const { data: existing } = await supabase
          .from("products")
          .select("id")
          .eq("slug", candidateSlug)
          .neq("id", productId)
          .maybeSingle()

        if (!existing) break
        candidateSlug = `${finalSlug}-${counter}`
        counter++
      }

      // 3. Update main product
      const { error: productUpdateErr } = await supabase
        .from("products")
        .update({
          name: name.trim(),
          slug: candidateSlug,
          brand: brand.trim(),
          description: description.trim(),
          product_type: productType,
          gender,
          category: category.trim(),
          fragrance_family: fragranceFamily.trim(),
          is_active: isActive,
          is_featured: isFeatured,
          updated_at: new Date().toISOString(),
        })
        .eq("id", productId)

      if (productUpdateErr) {
        throw new Error(productUpdateErr.message)
      }

      // 4. Synchronize Variants
      const variantsPayload =
        productType === "pack"
          ? [
              {
                ...(variants[0]?.id ? { id: variants[0].id } : {}),
                product_id: productId,
                size_ml: Math.max(1, packTotalMl || 20),
                price: Number(packPrice),
                stock_quantity: 9999,
                is_available: true,
                updated_at: new Date().toISOString(),
              },
            ]
          : variants.map((v) => {
              const item: any = {
                product_id: productId,
                size_ml: Number(v.size_ml),
                price: Number(v.price),
                stock_quantity: Number(v.stock_quantity),
                is_available: Boolean(v.is_available),
                updated_at: new Date().toISOString(),
              }
              if (v.id) item.id = v.id
              return item
            })

      const currentVariantIds = variantsPayload.map((v: any) => v.id).filter(Boolean) as string[]
      const variantsToDelete = originalVariantIds.filter(
        (id) => !currentVariantIds.includes(id)
      )

      if (variantsToDelete.length > 0) {
        await supabase
          .from("product_variants")
          .delete()
          .in("id", variantsToDelete)
      }

      const { error: variantsUpsertErr } = await supabase
        .from("product_variants")
        .upsert(variantsPayload)

      if (variantsUpsertErr) {
        throw new Error(
          `Erreur lors de la mise à jour des formats : ${variantsUpsertErr.message}`
        )
      }

      // 4b. Synchronize Pack Items
      await supabase
        .from("pack_items")
        .delete()
        .eq("pack_product_id", productId)

      if (productType === "pack") {
        if (packItems.length === 0) {
          throw new Error("Veuillez ajouter au moins un parfum dans le contenu du pack.")
        }
        const packPayload = packItems.map((pi) => ({
          pack_product_id: productId,
          component_variant_id: pi.component_variant_id,
          quantity: pi.quantity,
        }))
        const { error: packErr } = await supabase
          .from("pack_items")
          .insert(packPayload)
        if (packErr) {
          throw new Error(`Erreur lors de la mise à jour du pack : ${packErr.message}`)
        }
      }

      // 5. Synchronize Images
      const currentImageIds = validImages.map((img) => img.id).filter(Boolean) as string[]
      const imagesToDelete = originalImageIds.filter(
        (id) => !currentImageIds.includes(id)
      )

      if (imagesToDelete.length > 0) {
        await supabase
          .from("product_images")
          .delete()
          .in("id", imagesToDelete)
      }

      if (validImages.length > 0) {
        const imagesPayload = validImages.map((img, index) => {
          const item: any = {
            product_id: productId,
            image_url: img.image_url,
            alt_text: img.alt_text,
            is_primary: img.is_primary,
            display_order: index,
          }
          if (img.id) item.id = img.id
          return item
        })

        const { error: imagesUpsertErr } = await supabase
          .from("product_images")
          .upsert(imagesPayload)

        if (imagesUpsertErr) {
          throw new Error(
            `Erreur lors de la mise à jour des images : ${imagesUpsertErr.message}`
          )
        }
      }

      // Success -> Redirect to products list
      toast.success(`Le parfum « ${name.trim()} » a été mis à jour avec succès !`)
      router.push("/admin/products")
      router.refresh()
    } catch (err: any) {
      const msg = err?.message || "Une erreur est survenue lors de l'enregistrement."
      setError(msg)
      toast.error(msg)
      setSubmitting(false)
    }
  }

  // Loading skeleton state
  if (initialLoading) {
    return (
      <div className="max-w-4xl mx-auto space-y-6 animate-pulse py-8">
        <div className="h-6 w-32 bg-[#eae7e1] rounded" />
        <div className="h-10 w-64 bg-[#eae7e1] rounded" />
        <div className="h-64 bg-white rounded-xl border border-[#eae7e1]" />
        <div className="h-48 bg-white rounded-xl border border-[#eae7e1]" />
      </div>
    )
  }

  // Not found / error state
  if (fetchError) {
    return (
      <div className="max-w-xl mx-auto text-center py-16 space-y-4">
        <div className="w-12 h-12 rounded-full bg-[#fee2e2] text-[#b91c1c] mx-auto flex items-center justify-center">
          <AlertCircle size={24} />
        </div>
        <h2 className="font-serif text-xl font-medium text-[#171716]">
          Impossible de charger le parfum
        </h2>
        <p className="text-xs text-[#706e68]">{fetchError}</p>
        <Link
          href="/admin/products"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#171716] text-white text-xs font-medium"
        >
          <ArrowLeft size={14} /> Retour à la liste
        </Link>
      </div>
    )
  }

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-16">
      {/* Top Header & Breadcrumb */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/admin/products"
            className="inline-flex items-center gap-1.5 text-xs text-[#706e68] hover:text-[#171716] transition-colors"
          >
            <ArrowLeft size={13} />
            <span>Retour aux produits</span>
          </Link>
          <h1 className="font-serif text-2xl lg:text-3xl font-medium text-[#171716] tracking-tight">
            Modifier {name || "le parfum"}
          </h1>
          <p className="text-xs text-[#706e68]">
            Mettez à jour les informations, formats et visuels de cette fragrance.
          </p>
        </div>

        {slug && (
          <Link
            href={`/parfums/${slug}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#dfddd7] bg-white text-xs font-medium text-[#171716] hover:bg-[#faf9f7] transition-colors self-start sm:self-auto"
          >
            <ExternalLink size={13} />
            <span>Voir sur la boutique</span>
          </Link>
        )}
      </div>

      {/* Global Error Banner */}
      {error && (
        <div className="p-4 rounded-xl border border-[#fecaca] bg-[#fee2e2]/60 text-xs text-[#b91c1c] flex items-start gap-3">
          <AlertCircle size={18} className="shrink-0 mt-0.5" />
          <div className="space-y-1">
            <strong className="font-semibold">Action impossible</strong>
            <p>{error}</p>
          </div>
        </div>
      )}

      {/* Edit Form */}
      <form onSubmit={handleSubmit} className="space-y-8">
        {/* SECTION 1: Informations Générales */}
        <section className="bg-white rounded-xl border border-[#eae7e1] p-6 lg:p-8 space-y-6 shadow-sm">
          <div className="flex items-center gap-2.5 pb-4 border-b border-[#f2f0eb]">
            <Package size={18} className="text-[#a78e6e]" />
            <div>
              <h2 className="font-serif text-lg font-medium text-[#171716]">
                1. Informations Générales
              </h2>
              <p className="text-[11px] text-[#777672]">
                Identité principale du parfum et description olfactive.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Nom */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#171716]">
                Nom du parfum <span className="text-[#a78e6e]">*</span>
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Stronger With You"
                className="w-full px-3.5 py-2 rounded-lg border border-[#dfddd7] bg-white text-xs font-medium text-[#171716] focus:outline-none focus:border-[#171716] transition-colors"
              />
            </div>

            {/* Marque */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#171716]">
                Maison / Marque <span className="text-[#a78e6e]">*</span>
              </label>
              <input
                type="text"
                required
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="Ex: Emporio Armani"
                className="w-full px-3.5 py-2 rounded-lg border border-[#dfddd7] bg-white text-xs font-medium text-[#171716] focus:outline-none focus:border-[#171716] transition-colors"
              />
            </div>
          </div>

          {/* Slug */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#171716] flex items-center justify-between">
              <span>Slug URL (identifiant web)</span>
              <button
                type="button"
                onClick={() => setSlug(slugify(name))}
                className="text-[11px] text-[#a78e6e] hover:underline"
              >
                Régénérer depuis le nom
              </button>
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-2 text-xs text-[#99948a] font-mono pointer-events-none">
                /parfums/
              </span>
              <input
                type="text"
                required
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="stronger-with-you"
                className="w-full pl-22 pr-3.5 py-2 rounded-lg border border-[#dfddd7] bg-white text-xs font-mono text-[#171716] focus:outline-none focus:border-[#171716] transition-colors"
              />
            </div>
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#171716]">
              Description & Sillage
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Décrivez les émotions, l'accord principal et la tenue du parfum..."
              className="w-full px-3.5 py-2 rounded-lg border border-[#dfddd7] bg-white text-xs text-[#171716] focus:outline-none focus:border-[#171716] transition-colors resize-y"
            />
          </div>
        </section>

        {/* SECTION 2: Classification & Visibilité */}
        <section className="bg-white rounded-xl border border-[#eae7e1] p-6 lg:p-8 space-y-6 shadow-sm">
          <div className="flex items-center gap-2.5 pb-4 border-b border-[#f2f0eb]">
            <Sparkles size={18} className="text-[#a78e6e]" />
            <div>
              <h2 className="font-serif text-lg font-medium text-[#171716]">
                2. Classification & Visibilité
              </h2>
              <p className="text-[11px] text-[#777672]">
                Type de produit, famille olfactive et statut d&apos;affichage.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            {/* Type */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#171716]">
                Type de produit
              </label>
              <select
                value={productType}
                onChange={(e) => {
                  const nextType = e.target.value as "decant" | "perfume_complet" | "pack"
                  setProductType(nextType)
                  if (nextType === "pack") {
                    setCategory("Packs")
                  } else if (category === "Packs") {
                    setCategory("Mixte")
                  }
                }}
                className="w-full px-3 py-2 rounded-lg border border-[#dfddd7] bg-white text-xs text-[#171716] focus:outline-none focus:border-[#171716]"
              >
                <option value="decant">Décant (Échantillon)</option>
                <option value="perfume_complet">Flacon Complet</option>
                <option value="pack">Pack (Coffret / Duo)</option>
              </select>
            </div>

            {/* Genre */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#171716]">
                Public cible
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as any)}
                className="w-full px-3 py-2 rounded-lg border border-[#dfddd7] bg-white text-xs text-[#171716] focus:outline-none focus:border-[#171716]"
              >
                <option value="both">Mixte (Unisexe)</option>
                <option value="men">Homme (Pour lui)</option>
                <option value="women">Femme (Pour elle)</option>
              </select>
            </div>

            {/* Catégorie */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#171716]">
                Famille Boutique
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#dfddd7] bg-white text-xs text-[#171716] focus:outline-none focus:border-[#171716]"
              >
                <option value="Mixte">Mixte</option>
                <option value="Homme">Homme</option>
                <option value="Femme">Femme</option>
              </select>
            </div>

            {/* Famille Olfactive */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#171716]">
                Famille Olfactive
              </label>
              <input
                type="text"
                value={fragranceFamily}
                onChange={(e) => setFragranceFamily(e.target.value)}
                placeholder="Ex: Boisé Ambré"
                className="w-full px-3 py-2 rounded-lg border border-[#dfddd7] bg-white text-xs text-[#171716] focus:outline-none focus:border-[#171716]"
              />
            </div>
          </div>

          {/* Toggles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <label className="flex items-center gap-3 p-3.5 rounded-lg border border-[#dfddd7] bg-[#faf9f7] cursor-pointer hover:bg-[#f6f4ef] transition-colors">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="w-4 h-4 rounded text-[#171716] focus:ring-[#171716] accent-[#171716]"
              />
              <div>
                <span className="text-xs font-semibold text-[#171716] block">
                  Produit Actif
                </span>
                <span className="text-[11px] text-[#706e68]">
                  Visible et disponible à la commande sur la vitrine.
                </span>
              </div>
            </label>

            <label className="flex items-center gap-3 p-3.5 rounded-lg border border-[#dfddd7] bg-[#faf9f7] cursor-pointer hover:bg-[#f6f4ef] transition-colors">
              <input
                type="checkbox"
                checked={isFeatured}
                onChange={(e) => setIsFeatured(e.target.checked)}
                className="w-4 h-4 rounded text-[#171716] focus:ring-[#171716] accent-[#171716]"
              />
              <div>
                <span className="text-xs font-semibold text-[#171716] block">
                  Mis en avant (Incontournable)
                </span>
                <span className="text-[11px] text-[#706e68]">
                  Mis en valeur sur la page d&apos;accueil.
                </span>
              </div>
            </label>
          </div>
        </section>

        {productType === "pack" && (
          <PackBuilder
            items={packItems}
            onChange={setPackItems}
            packPrice={packPrice}
            onPackPriceChange={setPackPrice}
            onTotalMlChange={setPackTotalMl}
            excludeProductId={productId}
          />
        )}

        {/* SECTION 3: Variantes de Format */}
        {productType !== "pack" && (
        <section className="bg-white rounded-xl border border-[#eae7e1] p-6 lg:p-8 space-y-6 shadow-sm">
          <div className="flex items-center justify-between pb-4 border-b border-[#f2f0eb]">
            <div className="flex items-center gap-2.5">
              <Layers size={18} className="text-[#a78e6e]" />
              <div>
                <h2 className="font-serif text-lg font-medium text-[#171716]">
                  3. Formats & Tarification (Variantes)
                </h2>
                <p className="text-[11px] text-[#777672]">
                  Définissez les contenances disponibles, leurs prix en DH et le stock.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={addVariant}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-[#dfddd7] hover:bg-[#faf9f7] text-xs font-medium text-[#171716] transition-colors"
            >
              <Plus size={14} />
              <span>Ajouter un format</span>
            </button>
          </div>

          <div className="space-y-3">
            {variants.map((variant, index) => (
              <div
                key={variant.id || index}
                className="p-4 rounded-lg border border-[#eae7e1] bg-[#faf9f7] flex flex-col md:flex-row gap-4 items-start md:items-center justify-between"
              >
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1 w-full">
                  {/* Size */}
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-semibold text-[#8c8982]">
                      Contenance (ML)
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min="1"
                        step="1"
                        required
                        value={variant.size_ml}
                        onChange={(e) =>
                          updateVariant(
                            index,
                            "size_ml",
                            e.target.value === "" ? "" : Number(e.target.value)
                          )
                        }
                        placeholder="10"
                        className="w-full px-3 py-1.5 rounded border border-[#dfddd7] bg-white text-xs font-medium text-[#171716] focus:outline-none focus:border-[#171716]"
                      />
                      <span className="absolute right-2.5 top-1.5 text-[11px] text-[#99948a] pointer-events-none">
                        ML
                      </span>
                    </div>
                  </div>

                  {/* Price */}
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-semibold text-[#8c8982]">
                      Prix (DH)
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min="0"
                        step="1"
                        required
                        value={variant.price}
                        onChange={(e) =>
                          updateVariant(
                            index,
                            "price",
                            e.target.value === "" ? "" : Number(e.target.value)
                          )
                        }
                        placeholder="80"
                        className="w-full px-3 py-1.5 rounded border border-[#dfddd7] bg-white text-xs font-medium text-[#171716] focus:outline-none focus:border-[#171716]"
                      />
                      <span className="absolute right-2.5 top-1.5 text-[11px] text-[#99948a] pointer-events-none">
                        DH
                      </span>
                    </div>
                  </div>

                  {/* Stock */}
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-semibold text-[#8c8982]">
                      Stock
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      required
                      value={variant.stock_quantity}
                      onChange={(e) =>
                        updateVariant(
                          index,
                          "stock_quantity",
                          e.target.value === "" ? "" : Number(e.target.value)
                        )
                      }
                      placeholder="25"
                      className="w-full px-3 py-1.5 rounded border border-[#dfddd7] bg-white text-xs font-medium text-[#171716] focus:outline-none focus:border-[#171716]"
                    />
                  </div>

                  {/* Availability */}
                  <div className="space-y-1 flex flex-col justify-end">
                    <label className="flex items-center gap-2 cursor-pointer pb-2">
                      <input
                        type="checkbox"
                        checked={variant.is_available}
                        onChange={(e) =>
                          updateVariant(index, "is_available", e.target.checked)
                        }
                        className="w-4 h-4 rounded text-[#171716] focus:ring-[#171716] accent-[#171716]"
                      />
                      <span className="text-xs text-[#171716] select-none">
                        {variant.is_available ? "En stock" : "Rupture"}
                      </span>
                    </label>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => removeVariant(index)}
                  disabled={variants.length <= 1}
                  className="self-end md:self-center p-2 text-[#99948a] hover:text-[#b91c1c] hover:bg-[#fee2e2]/60 rounded transition-colors disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                  title="Supprimer cette variante"
                >
                  <Trash2 size={18} />
                </button>
              </div>
            ))}
          </div>
        </section>
        )}

        {/* SECTION 4: Galerie d'Images & Téléversement */}
        <section className="bg-white rounded-xl border border-[#eae7e1] p-6 lg:p-8 space-y-6 shadow-sm">
          <div className="flex items-center justify-between pb-4 border-b border-[#f2f0eb]">
            <div className="flex items-center gap-2.5">
              <ImageIcon size={18} className="text-[#a78e6e]" />
              <div>
                <h2 className="font-serif text-lg font-medium text-[#171716]">
                  4. Photographies & Galerie Visuelle
                </h2>
                <p className="text-[11px] text-[#777672]">
                  Téléversez vos photos directement depuis votre ordinateur ou indiquez des liens externes.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={addImage}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-[#dfddd7] hover:bg-[#faf9f7] text-xs font-medium text-[#171716] transition-colors"
            >
              <Plus size={14} />
              <span>Ajouter une URL manuelle</span>
            </button>
          </div>

          {/* Hidden File Input */}
          <input
            type="file"
            ref={fileInputRef}
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                handleFileUpload(e.target.files)
              }
            }}
            multiple
            accept="image/*"
            className="hidden"
          />

          {/* Drag & Drop Dropzone */}
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`relative rounded-xl border-2 border-dashed p-8 text-center cursor-pointer transition-all ${
              isDragging
                ? "border-[#a78e6e] bg-[#fbf9f5] scale-[1.005]"
                : "border-[#dfddd7] hover:border-[#a78e6e] bg-[#faf9f7] hover:bg-[#fcfbfa]"
            }`}
          >
            {uploadingImages ? (
              <div className="flex flex-col items-center justify-center py-4 space-y-2">
                <Loader2 size={32} className="animate-spin text-[#a78e6e]" />
                <p className="text-xs font-medium text-[#171716]">
                  Téléversement des images vers le serveur en cours...
                </p>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center space-y-2">
                <div className="w-12 h-12 rounded-full bg-white border border-[#dfddd7] flex items-center justify-center text-[#a78e6e] shadow-xs">
                  <UploadCloud size={24} />
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#171716]">
                    Glissez-déposez de nouvelles photos ici, ou{" "}
                    <span className="text-[#a78e6e] underline underline-offset-2">
                      cliquez pour parcourir vos dossiers
                    </span>
                  </p>
                  <p className="text-[11px] text-[#8c8982] mt-0.5">
                    Sélectionnez les images depuis votre ordinateur (JPG, PNG, WEBP — max 10 Mo par image)
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Upload Error Banner */}
          {uploadError && (
            <div className="p-3 bg-[#fee2e2]/60 border border-[#fecaca] rounded-lg text-xs text-[#b91c1c] flex items-center gap-2">
              <AlertCircle size={15} className="shrink-0" />
              <span>{uploadError}</span>
            </div>
          )}

          {/* Images List */}
          <div className="space-y-4">
            {images.map((image, index) => (
              <div
                key={image.id || index}
                className="p-4 rounded-lg border border-[#eae7e1] bg-[#faf9f7] flex flex-col md:flex-row gap-4 items-start md:items-center justify-between"
              >
                {/* Visual Thumbnail */}
                <div className="w-16 h-16 shrink-0 rounded-lg border border-[#dfddd7] bg-white overflow-hidden flex items-center justify-center relative">
                  {image.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={image.image_url}
                      alt={image.alt_text || "Aperçu"}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        ;(e.target as HTMLElement).style.display = "none"
                      }}
                    />
                  ) : (
                    <ImageIcon size={20} className="text-[#c4bfb6]" />
                  )}
                  {image.is_primary && (
                    <span className="absolute top-1 right-1 w-2.5 h-2.5 rounded-full bg-[#a78e6e] ring-2 ring-white" />
                  )}
                </div>

                <div className="flex-1 w-full space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[10px] uppercase font-semibold text-[#8c8982]">
                        Chemin / URL de l&apos;image
                      </label>
                      <input
                        type="text"
                        value={image.image_url}
                        onChange={(e) => updateImage(index, "image_url", e.target.value)}
                        placeholder="https://... ou /uploads/products/... ou /images/perfums/..."
                        className="w-full px-3 py-1.5 rounded border border-[#dfddd7] bg-white text-xs text-[#171716] focus:outline-none focus:border-[#171716]"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] uppercase font-semibold text-[#8c8982]">
                        Texte alternatif (Alt text)
                      </label>
                      <input
                        type="text"
                        value={image.alt_text}
                        onChange={(e) => updateImage(index, "alt_text", e.target.value)}
                        placeholder="Ex: Flacon de parfum Baccarat Rouge 540"
                        className="w-full px-3 py-1.5 rounded border border-[#dfddd7] bg-white text-xs text-[#171716] focus:outline-none focus:border-[#171716]"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <label className="inline-flex items-center gap-2 cursor-pointer text-xs">
                      <input
                        type="radio"
                        name="primary_image"
                        checked={image.is_primary}
                        onChange={() => updateImage(index, "is_primary", true)}
                        className="w-3.5 h-3.5 text-[#a78e6e] accent-[#a78e6e]"
                      />
                      <span className={image.is_primary ? "font-semibold text-[#a78e6e]" : "text-[#706e68]"}>
                        Image Principale de couverture
                      </span>
                    </label>

                    {image.image_url && (
                      <span className="text-[10px] text-[#059669] font-medium flex items-center gap-1">
                        <Check size={12} />
                        {image.image_url.startsWith("/uploads/")
                          ? "Fichier téléversé sur le serveur"
                          : "URL configurée"}
                      </span>
                    )}
                  </div>
                </div>

                {/* Remove Image */}
                <button
                  type="button"
                  onClick={() => removeImage(index)}
                  className="p-2 text-[#99948a] hover:text-[#b91c1c] hover:bg-[#fee2e2]/60 rounded transition-colors self-end md:self-center cursor-pointer"
                  title="Supprimer cette image"
                >
                  <Trash2 size={18} />
                </button>
              </div>
            ))}

            {images.length === 0 && (
              <p className="text-xs text-center text-[#8c8982] py-4 bg-[#faf9f7] rounded-lg border border-dashed border-[#dfddd7]">
                Aucune image configurée. Déposez des photos depuis votre ordinateur ci-dessus.
              </p>
            )}
          </div>
        </section>

        {/* Bottom Action Bar */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#eae7e1]">
          <Link
            href="/admin/products"
            className="px-4 py-2.5 text-xs font-medium text-[#55534e] hover:text-[#171716] border border-[#dfddd7] rounded-lg hover:bg-[#faf9f7] transition-colors"
          >
            Annuler
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="px-6 py-2.5 rounded-lg bg-[#171716] hover:bg-[#2b2a27] text-white text-xs font-medium tracking-wide flex items-center gap-2 transition-all shadow-sm disabled:opacity-50"
          >
            {submitting ? (
              <>
                <Loader2 size={15} className="animate-spin text-[#dfcaa7]" />
                <span className="text-white">Enregistrement en cours...</span>
              </>
            ) : (
              <>
                <Check size={15} className="text-white" />
                <span className="text-white">Mettre à jour le parfum</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  )
}
