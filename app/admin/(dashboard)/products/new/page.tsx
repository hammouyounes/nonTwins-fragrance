"use client"

import { useState, useRef } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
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
  Upload,
} from "lucide-react"
import { createBrowserClient } from "@/lib/supabase/client"
import { toast } from "sonner"
import { PackBuilder, type PackComponentDraft } from "@/components/admin/pack-builder"

interface VariantInput {
  size_ml: number | ""
  price: number | ""
  stock_quantity: number | ""
  is_available: boolean
}

interface ImageInput {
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

export default function AddProductPage() {
  const router = useRouter()
  const supabase = createBrowserClient()

  // General info
  const [name, setName] = useState("")
  const [brand, setBrand] = useState("")
  const [slug, setSlug] = useState("")
  const [slugCustomized, setSlugCustomized] = useState(false)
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

  // Variants (default with 10 ML and 20 ML for luxury decants)
  const [variants, setVariants] = useState<VariantInput[]>([
    { size_ml: 10, price: 80, stock_quantity: 25, is_available: true },
    { size_ml: 20, price: 150, stock_quantity: 15, is_available: true },
  ])

  // Images
  const [images, setImages] = useState<ImageInput[]>([
    {
      image_url: "",
      alt_text: "",
      is_primary: true,
    },
  ])

  // UI state
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [uploadingImages, setUploadingImages] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Auto-slug update
  const handleNameChange = (val: string) => {
    setName(val)
    if (!slugCustomized) {
      setSlug(slugify(val))
    }
  }

  // Variant operations
  const addVariant = () => {
    // Propose standard default size depending on existing ones
    const existingSizes = variants.map((v) => Number(v.size_ml))
    let nextSize = 10
    if (existingSizes.includes(10) && !existingSizes.includes(20)) nextSize = 20
    else if (existingSizes.includes(20) && !existingSizes.includes(50)) nextSize = 50
    else if (existingSizes.includes(50) && !existingSizes.includes(100)) nextSize = 100
    else nextSize = Math.max(...existingSizes, 0) + 10

    setVariants([
      ...variants,
      {
        size_ml: nextSize,
        price: 90,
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
      setError("Un produit doit comporter au moins une variante de contenance.")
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
        alt_text: "",
        is_primary: images.length === 0,
      },
    ])
  }

  const updateImage = (index: number, field: keyof ImageInput, value: any) => {
    const updated = [...images]
    if (field === "is_primary" && value === true) {
      // Ensure only one image is primary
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
    // If the removed image was primary, set the first one as primary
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
        throw new Error(result.error || "Erreur lors du téléversement des images.")
      }

      if (result.files && result.files.length > 0) {
        const newUploadedItems: ImageInput[] = result.files.map(
          (fileData: { url: string; originalName: string }, idx: number) => ({
            image_url: fileData.url,
            alt_text: `${name || "Parfum"} - ${brand || "nonTwins"}`,
            is_primary: images.length === 0 && idx === 0,
          })
        )

        // Filter out empty initial slots
        const existingValid = images.filter((img) => Boolean(img.image_url.trim()))
        const combined = [...existingValid, ...newUploadedItems]

        // Ensure at least one image is marked primary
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
    e.stopPropagation()
    setIsDragging(true)
  }

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFileUpload(e.dataTransfer.files)
    }
  }

  // Form submission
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
        const msg = "Veuillez renseigner au moins une variante (format / prix)."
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
          const msg = "Chaque taille doit être un nombre entier positif en ml (ex: 10, 20)."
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
          const msg = `Format dupliqué : vous avez défini plusieurs variantes de ${size} ml pour ce parfum.`
          setError(msg)
          toast.error(msg)
          return
        }
        sizesSet.add(size)
      }
    }

    // Filter valid images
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

    let createdProductId: string | null = null

    try {
      // 2. Safe unique slug resolution
      let candidateSlug = finalSlug
      let counter = 1
      while (true) {
        const { data: existing } = await supabase
          .from("products")
          .select("id")
          .eq("slug", candidateSlug)
          .maybeSingle()

        if (!existing) break
        candidateSlug = `${finalSlug}-${counter}`
        counter++
      }

      // 3. Save Product first
      const { data: productData, error: productError } = await supabase
        .from("products")
        .insert({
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
        })
        .select("id")
        .single()

      if (productError || !productData) {
        throw new Error(productError?.message || "Erreur lors de la création du produit.")
      }

      createdProductId = productData.id

      // 4. Save Variants with product_id
      const variantsPayload =
        productType === "pack"
          ? [
              {
                product_id: createdProductId,
                size_ml: Math.max(1, packTotalMl || 20),
                price: Number(packPrice),
                stock_quantity: 9999,
                is_available: true,
              },
            ]
          : variants.map((v) => ({
              product_id: createdProductId,
              size_ml: Number(v.size_ml),
              price: Number(v.price),
              stock_quantity: Number(v.stock_quantity),
              is_available: Boolean(v.is_available),
            }))

      const { error: variantsError } = await supabase
        .from("product_variants")
        .insert(variantsPayload)

      if (variantsError) {
        throw new Error(`Erreur lors de l'enregistrement des variantes: ${variantsError.message}`)
      }

      // 4b. Save Pack Items if this product is a bundle pack
      if (productType === "pack") {
        if (packItems.length === 0) {
          throw new Error("Veuillez ajouter au moins un parfum dans le contenu du pack.")
        }
        const packPayload = packItems.map((pi) => ({
          pack_product_id: createdProductId,
          component_variant_id: pi.component_variant_id,
          quantity: pi.quantity,
        }))
        const { error: packErr } = await supabase
          .from("pack_items")
          .insert(packPayload)

        if (packErr) {
          throw new Error(`Erreur lors de l'enregistrement du pack: ${packErr.message}`)
        }
      }

      // 5. Save Images if any provided
      if (validImages.length > 0) {
        const imagesPayload = validImages.map((img, index) => ({
          product_id: createdProductId,
          image_url: img.image_url,
          alt_text: img.alt_text,
          is_primary: img.is_primary,
          display_order: index,
        }))

        const { error: imagesError } = await supabase
          .from("product_images")
          .insert(imagesPayload)

        if (imagesError) {
          throw new Error(`Erreur lors de l'enregistrement des images: ${imagesError.message}`)
        }
      }

      // Success -> Redirect to products list
      toast.success(`Le parfum « ${name.trim()} » a été créé avec succès !`)
      router.push("/admin/products")
      router.refresh()
    } catch (err: any) {
      // Rollback: delete the created product if sub-records failed
      if (createdProductId) {
        try {
          await supabase.from("products").delete().eq("id", createdProductId)
        } catch (cleanupErr) {
          console.error("Cleanup error after failed creation:", cleanupErr)
        }
      }
      const msg = err?.message || "Une erreur est survenue lors de l'enregistrement du produit."
      setError(msg)
      toast.error(msg)
      setSubmitting(false)
    }
  }

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-16 font-sans">
      {/* Top Header */}
      <div className="flex items-center justify-between border-b border-[#eae7e1] pb-5">
        <div className="space-y-1">
          <Link
            href="/admin/products"
            className="inline-flex items-center gap-1.5 text-xs text-[#706e68] hover:text-[#171716] transition-colors mb-1"
          >
            <ArrowLeft size={14} /> Retour à la liste des parfums
          </Link>
          <h1 className="font-serif text-2xl lg:text-3xl font-normal text-[#171716]">
            Nouveau Parfum & Décants
          </h1>
          <p className="text-xs text-[#777672]">
            Renseignez les informations de la fragrance, ses formats de contenance et sa galerie visuelle.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/admin/products"
            className="px-3.5 py-2 text-xs font-medium text-[#55534e] hover:text-[#171716] border border-[#dfddd7] rounded hover:bg-[#faf9f7] transition-colors"
          >
            Annuler
          </Link>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitting}
            className="px-5 py-2 rounded bg-[#171716] hover:bg-[#2b2a27] text-white text-xs font-medium tracking-wide flex items-center gap-2 transition-all shadow-sm disabled:opacity-50"
          >
            {submitting ? (
              <>
                <Loader2 size={14} className="animate-spin text-[#dfcaa7]" />
                <span>Enregistrement...</span>
              </>
            ) : (
              <>
                <Check size={14} />
                <span>Créer le parfum</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Global Error Banner */}
      {error && (
        <div
          className="p-4 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] flex items-start gap-3 text-xs shadow-sm animate-in fade-in"
          role="alert"
        >
          <AlertCircle size={17} className="shrink-0 mt-0.5 text-[#dc2626]" />
          <div className="leading-relaxed font-medium">{error}</div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-8">
        {/* SECTION 1: Informations Générales */}
        <section className="bg-white rounded-xl border border-[#eae7e1] p-6 lg:p-8 space-y-6 shadow-sm">
          <div className="flex items-center gap-2.5 pb-4 border-b border-[#f2f0eb]">
            <Package size={18} className="text-[#a78e6e]" />
            <h2 className="font-serif text-lg font-medium text-[#171716]">
              1. Informations Générales
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Nom du parfum */}
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#403e39]">
                Nom du parfum <span className="text-[#b91c1c]">*</span>
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="Ex: Baccarat Rouge 540"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#dfddd7] bg-white text-xs text-[#171716] placeholder:text-[#a8a59d] focus:outline-none focus:border-[#171716] focus:ring-1 focus:ring-[#171716] transition-all"
              />
            </div>

            {/* Marque / Maison */}
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#403e39]">
                Maison / Marque <span className="text-[#b91c1c]">*</span>
              </label>
              <input
                type="text"
                required
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="Ex: Maison Francis Kurkdjian"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#dfddd7] bg-white text-xs text-[#171716] placeholder:text-[#a8a59d] focus:outline-none focus:border-[#171716] focus:ring-1 focus:ring-[#171716] transition-all"
              />
            </div>

            {/* Slug URL */}
            <div className="space-y-1.5 md:col-span-2">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-medium text-[#403e39]">
                  Identifiant URL (Slug)
                </label>
                <span className="text-[10px] text-[#8c8982]">
                  Généré automatiquement ou personnalisable
                </span>
              </div>
              <div className="flex items-center rounded-lg border border-[#dfddd7] bg-[#faf9f7] overflow-hidden focus-within:border-[#171716] focus-within:ring-1 focus-within:ring-[#171716]">
                <span className="px-3 text-xs text-[#99948a] select-none bg-[#f2f0ec] py-2.5 border-r border-[#dfddd7]">
                  /parfums/
                </span>
                <input
                  type="text"
                  value={slug}
                  onChange={(e) => {
                    setSlugCustomized(true)
                    setSlug(e.target.value)
                  }}
                  placeholder="baccarat-rouge-540"
                  className="w-full px-3 py-2.5 bg-transparent text-xs text-[#171716] focus:outline-none"
                />
              </div>
            </div>

            {/* Description */}
            <div className="space-y-1.5 md:col-span-2">
              <label className="block text-xs font-medium text-[#403e39]">
                Description olfactive
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Décrivez les émotions, l'intensité et l'aura de ce parfum..."
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#dfddd7] bg-white text-xs text-[#171716] placeholder:text-[#a8a59d] focus:outline-none focus:border-[#171716] focus:ring-1 focus:ring-[#171716] transition-all"
              />
            </div>
          </div>
        </section>

        {/* SECTION 2: Classification & Visibilité */}
        <section className="bg-white rounded-xl border border-[#eae7e1] p-6 lg:p-8 space-y-6 shadow-sm">
          <div className="flex items-center gap-2.5 pb-4 border-b border-[#f2f0eb]">
            <Layers size={18} className="text-[#a78e6e]" />
            <h2 className="font-serif text-lg font-medium text-[#171716]">
              2. Classification & Visibilité
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Type de produit */}
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#403e39]">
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
                className="w-full px-3 py-2.5 rounded-lg border border-[#dfddd7] bg-white text-xs text-[#171716] focus:outline-none focus:border-[#171716]"
              >
                <option value="decant">Décant (Échantillon / Format découverte)</option>
                <option value="perfume_complet">Flacon Complet (Bouteille d&apos;origine)</option>
                <option value="pack">Pack (Coffret / Duo de parfums)</option>
              </select>
            </div>

            {/* Genre */}
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#403e39]">
                Genre cible
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as "men" | "women" | "both")}
                className="w-full px-3 py-2.5 rounded-lg border border-[#dfddd7] bg-white text-xs text-[#171716] focus:outline-none focus:border-[#171716]"
              >
                <option value="both">Mixte / Unisexe (both)</option>
                <option value="men">Homme (men)</option>
                <option value="women">Femme (women)</option>
              </select>
            </div>

            {/* Catégorie */}
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#403e39]">
                Catégorie vitrine
              </label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Ex: Homme, Femme, ou Mixte"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#dfddd7] bg-white text-xs text-[#171716] focus:outline-none focus:border-[#171716]"
              />
            </div>

            {/* Famille Olfactive */}
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#403e39]">
                Famille olfactive
              </label>
              <input
                type="text"
                value={fragranceFamily}
                onChange={(e) => setFragranceFamily(e.target.value)}
                placeholder="Ex: Boisé Ambré, Oriental Floral, Aquatique..."
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#dfddd7] bg-white text-xs text-[#171716] focus:outline-none focus:border-[#171716]"
              />
            </div>

            {/* Statuts Toggles */}
            <div className="md:col-span-2 pt-2 border-t border-[#f2f0eb] grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex items-center gap-3 p-3.5 rounded-lg border border-[#dfddd7] bg-[#faf9f7] cursor-pointer hover:bg-[#f5f2ec] transition-colors">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="w-4 h-4 rounded text-[#171716] focus:ring-[#171716] accent-[#171716]"
                />
                <div className="space-y-0.5">
                  <span className="text-xs font-medium text-[#171716] block">
                    Produit Actif (Disponible en boutique)
                  </span>
                  <span className="text-[10px] text-[#7a7872] block">
                    Visible pour les clients sur le catalogue en ligne.
                  </span>
                </div>
              </label>

              <label className="flex items-center gap-3 p-3.5 rounded-lg border border-[#dfddd7] bg-[#faf9f7] cursor-pointer hover:bg-[#f5f2ec] transition-colors">
                <input
                  type="checkbox"
                  checked={isFeatured}
                  onChange={(e) => setIsFeatured(e.target.checked)}
                  className="w-4 h-4 rounded text-[#171716] focus:ring-[#171716] accent-[#171716]"
                />
                <div className="space-y-0.5 flex-1">
                  <span className="text-xs font-medium text-[#171716] flex items-center gap-1.5">
                    <Sparkles size={13} className="text-[#a78e6e]" />
                    <span>Mettre en avant (Featured)</span>
                  </span>
                  <span className="text-[10px] text-[#7a7872] block">
                    S&apos;affiche dans la sélection de la page d&apos;accueil.
                  </span>
                </div>
              </label>
            </div>
          </div>
        </section>

        {productType === "pack" && (
          <PackBuilder
            items={packItems}
            onChange={setPackItems}
            packPrice={packPrice}
            onPackPriceChange={setPackPrice}
            onTotalMlChange={setPackTotalMl}
          />
        )}

        {/* SECTION 3: Variantes & Tarification */}
        {productType !== "pack" && (
        <section className="bg-white rounded-xl border border-[#eae7e1] p-6 lg:p-8 space-y-6 shadow-sm">
          <div className="flex items-center justify-between pb-4 border-b border-[#f2f0eb]">
            <div className="flex items-center gap-2.5">
              <Layers size={18} className="text-[#a78e6e]" />
              <div>
                <h2 className="font-serif text-lg font-medium text-[#171716]">
                  3. Variantes & Formats de contenance
                </h2>
                <p className="text-[11px] text-[#777672]">
                  Chaque format (ex: 10 ML, 20 ML) possède son propre prix et stock dédié.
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
                key={index}
                className="p-4 rounded-lg border border-[#eae7e1] bg-[#faf9f7] flex flex-col md:flex-row md:items-center gap-4 justify-between"
              >
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1">
                  {/* Size ML */}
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
                        ml
                      </span>
                    </div>
                  </div>

                  {/* Price MAD */}
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-semibold text-[#8c8982]">
                      Prix (MAD)
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min="0"
                        step="0.5"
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

                  {/* Stock Quantity */}
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-semibold text-[#8c8982]">
                      Quantité en Stock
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

                {/* Remove button */}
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
                <p className="text-[11px] text-[#777672]">
                  Veuillez patienter pendant l&apos;enregistrement des fichiers.
                </p>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center space-y-2">
                <div className="w-12 h-12 rounded-full bg-white border border-[#dfddd7] flex items-center justify-center text-[#a78e6e] shadow-xs">
                  <UploadCloud size={24} />
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#171716]">
                    Glissez-déposez vos photos ici, ou{" "}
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
                key={index}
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
                <span className="text-white">Création en cours...</span>
              </>
            ) : (
              <>
                <Check size={15} className="text-white" />
                <span className="text-white">Enregistrer le parfum</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  )
}
