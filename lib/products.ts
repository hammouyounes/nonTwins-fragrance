export type SizeOption = {
  variantId?: string
  size: string
  sizeMl?: number
  price: number
  available: boolean
}

export type PackItemInfo = {
  productId: string
  productName: string
  brand?: string
  sizeMl: number
  quantity: number
  available: boolean
}

export type Product = {
  id: string
  slug: string
  name: string
  brand: string
  category: "Homme" | "Femme" | "Mixte" | "Packs" | string
  description: string
  image: string
  notes?: { top?: string; heart?: string; base?: string }
  sizes: SizeOption[]
  featured?: boolean
  bestseller?: boolean
  isActive?: boolean
  productType?: string
  fragranceFamily?: string
  packItems?: PackItemInfo[]
}

export const formatPrice = (price: number) => `${price} DH`

/**
 * Maps a relational Supabase products row (with product_variants and product_images)
 * to the application Product model.
 */
export function mapDbProductToProduct(
  row: any,
  packItemsMap?: Map<string, PackItemInfo[]>
): Product {
  // Sort variants by size_ml ascending
  const rawVariants = Array.isArray(row.product_variants)
    ? row.product_variants
    : []

  const sortedVariants = [...rawVariants].sort(
    (a: any, b: any) => (a.size_ml || 0) - (b.size_ml || 0)
  )

  const packItems =
    packItemsMap instanceof Map
      ? packItemsMap.get(String(row.id))
      : undefined
  const allPackComponentsAvailable =
    !packItems || packItems.length === 0 || packItems.every((pi) => pi.available)

  const sizes: SizeOption[] = sortedVariants.map((v: any) => ({
    variantId: v.id ? String(v.id) : undefined,
    size: `${v.size_ml} ML`,
    sizeMl: Number(v.size_ml) || undefined,
    price: Number(v.price) || 0,
    available: Boolean(
      allPackComponentsAvailable &&
        v.is_available === true &&
        (v.stock_quantity === undefined || v.stock_quantity > 0)
    ),
  }))

  // If Supabase RLS filtered out variants (because is_available = false) or no variants exist,
  // find static size definitions for pricing but explicitly set available: false
  const staticMatch = products.find((p) => p.slug === row.slug)
  const fallbackOutOfStockSizes: SizeOption[] = staticMatch
    ? staticMatch.sizes.map((s) => ({ ...s, available: false }))
    : [
        { size: "10 ML", price: 80, available: false },
        { size: "20 ML", price: 150, available: false },
      ]

  // Find primary image or first available image
  const primaryImg =
    row.product_images?.find((img: any) => img.is_primary)?.image_url ||
    row.product_images?.[0]?.image_url ||
    "/images/hero-perfume.png"

  // Standardize category
  let categoryName = row.category || "Mixte"
  if (
    row.product_type === "pack" ||
    (typeof row.category === "string" &&
      row.category.toLowerCase().trim() === "packs")
  ) {
    categoryName = "Packs"
  } else if (
    row.gender === "men" &&
    (!row.category || row.category.toLowerCase().includes("men"))
  ) {
    categoryName = "Homme"
  } else if (
    row.gender === "women" &&
    (!row.category || row.category.toLowerCase().includes("women"))
  ) {
    categoryName = "Femme"
  }

  // Olfactory notes from fragrance family if available
  const notes = row.fragrance_family
    ? {
        top: `${row.fragrance_family} · Éclat aromatique`,
        heart: "Accord signature d'exception",
        base: "Sillage boisé et ambré raffiné",
      }
    : undefined

  return {
    id: String(row.id),
    slug: row.slug,
    name: row.name,
    brand: row.brand,
    category: categoryName,
    description: row.description || "",
    image: primaryImg,
    notes,
    sizes: sizes.length > 0 ? sizes : fallbackOutOfStockSizes,
    featured: Boolean(row.is_featured),
    bestseller: Boolean(row.is_featured),
    isActive: Boolean(row.is_active),
    productType: row.product_type,
    fragranceFamily: row.fragrance_family,
    ...(packItems && packItems.length > 0 ? { packItems } : {}),
  }
}

async function fetchPackItemsMap(
  supabaseUrl: string,
  supabaseKey: string,
  packProductIds: string[]
): Promise<Map<string, PackItemInfo[]>> {
  const map = new Map<string, PackItemInfo[]>()
  if (packProductIds.length === 0) return map

  try {
    const idsFilter = packProductIds.map((id) => encodeURIComponent(id)).join(",")
    const res = await fetch(
      `${supabaseUrl}/rest/v1/pack_items?pack_product_id=in.(${idsFilter})&select=pack_product_id,quantity,product_variants(id,size_ml,is_available,stock_quantity,products(id,name,brand,is_active))`,
      {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
        },
        cache: "no-store",
      }
    )
    if (!res.ok) return map
    const rows = await res.json()
    if (!Array.isArray(rows)) return map

    for (const r of rows) {
      const packId = String(r.pack_product_id)
      const variant = r.product_variants
      const prod = variant?.products
      const qty = Math.max(1, Number(r.quantity) || 1)
      const isCompAvailable = Boolean(
        variant &&
          prod &&
          prod.is_active !== false &&
          variant.is_available === true &&
          (variant.stock_quantity === undefined || variant.stock_quantity >= qty)
      )
      const existing = map.get(packId) || []
      existing.push({
        productId: prod?.id ? String(prod.id) : "",
        productName: prod?.name ? String(prod.name) : "Parfum indisponible",
        brand: prod?.brand ? String(prod.brand) : undefined,
        sizeMl: Number(variant?.size_ml) || 0,
        quantity: qty,
        available: isCompAvailable,
      })
      map.set(packId, existing)
    }
  } catch {
    // Gracefully ignore if pack_items table is not yet migrated
  }

  return map
}

/**
 * Fetches products from Supabase database.
 * Falls back to static seed products if database is unreachable or empty.
 */
export async function getProductsFromDB(options?: {
  onlyActive?: boolean
}): Promise<Product[]> {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const supabaseKey =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

    if (!supabaseUrl || !supabaseKey) {
      return products.filter(
        (p) => options?.onlyActive === false || p.isActive !== false
      )
    }

    const res = await fetch(
      `${supabaseUrl}/rest/v1/products?select=*,product_variants(*),product_images(*)&order=created_at.desc`,
      {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
        },
        cache: "no-store",
      }
    )

    if (!res.ok) {
      console.warn(
        "Could not fetch products from Supabase REST API, status:",
        res.status
      )
      return products.filter(
        (p) => options?.onlyActive === false || p.isActive !== false
      )
    }

    const data = await res.json()
    if (!Array.isArray(data) || data.length === 0) {
      return products.filter(
        (p) => options?.onlyActive === false || p.isActive !== false
      )
    }

    // STRICT: Only active products (is_active === true) are shown on the storefront
    const filtered =
      options?.onlyActive !== false
        ? data.filter((p: any) => p.is_active === true)
        : data

    const packIds = filtered
      .filter(
        (p: any) =>
          p.product_type === "pack" ||
          (typeof p.category === "string" &&
            p.category.toLowerCase().trim() === "packs")
      )
      .map((p: any) => String(p.id))

    const packItemsMap = await fetchPackItemsMap(supabaseUrl, supabaseKey, packIds)

    const mapped = filtered.map((row: any) =>
      mapDbProductToProduct(row, packItemsMap)
    )

    // Hide packs on the storefront if any component perfume is out of stock / inactive
    if (options?.onlyActive !== false) {
      return mapped.filter(
        (p: Product) =>
          !p.packItems ||
          p.packItems.length === 0 ||
          p.packItems.every((pi) => pi.available)
      )
    }

    return mapped
  } catch (err) {
    console.error("Error in getProductsFromDB:", err)
    return products.filter(
      (p) => options?.onlyActive === false || p.isActive !== false
    )
  }
}

/**
 * Fetches a single product by slug from Supabase database.
 * If the product is not active (is_active === false), returns null so it is not shown on the storefront.
 */
export async function getProductBySlugFromDB(
  slug: string,
  options?: { onlyActive?: boolean }
): Promise<Product | null> {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const supabaseKey =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

    if (!supabaseUrl || !supabaseKey) {
      const p = getProduct(slug)
      if (!p) return null
      if (options?.onlyActive !== false && p.isActive === false) return null
      return p
    }

    const res = await fetch(
      `${supabaseUrl}/rest/v1/products?slug=eq.${encodeURIComponent(slug)}&select=*,product_variants(*),product_images(*)`,
      {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
        },
        cache: "no-store",
      }
    )

    if (!res.ok) {
      const p = getProduct(slug)
      if (!p) return null
      if (options?.onlyActive !== false && p.isActive === false) return null
      return p
    }

    const data = await res.json()
    if (!Array.isArray(data) || data.length === 0) {
      const p = getProduct(slug)
      if (!p) return null
      if (options?.onlyActive !== false && p.isActive === false) return null
      return p
    }

    const row = data[0]

    // If product is not active, do NOT show it on the storefront!
    if (options?.onlyActive !== false && row.is_active === false) {
      return null
    }

    const isPack =
      row.product_type === "pack" ||
      (typeof row.category === "string" &&
        row.category.toLowerCase().trim() === "packs")

    const packItemsMap = isPack
      ? await fetchPackItemsMap(supabaseUrl, supabaseKey, [String(row.id)])
      : undefined

    const mapped = mapDbProductToProduct(row, packItemsMap)

    if (
      options?.onlyActive !== false &&
      mapped.packItems &&
      mapped.packItems.length > 0 &&
      mapped.packItems.some((pi) => !pi.available)
    ) {
      return null
    }

    return mapped
  } catch (err) {
    console.error(`Error in getProductBySlugFromDB('${slug}'):`, err)
    const p = getProduct(slug)
    if (!p) return null
    if (options?.onlyActive !== false && p.isActive === false) return null
    return p
  }
}

/**
 * Static catalog fallback for offline / build-time resilience.
 */
export const products: Product[] = [
  {
    id: "1",
    slug: "stronger-with-you",
    name: "Stronger With You",
    brand: "Emporio Armani",
    category: "Homme",
    description: "Une fragrance addictive et chaleureuse, où la fraîcheur aromatique rencontre une douceur enveloppante vanillée.",
    image: "/images/perfums/perfume-strong.webp",
    notes: {
      top: "Cardamome, poivre rose, feuilles de violette",
      heart: "Sauge, lavande, melon",
      base: "Vanille, châtaigne confite, bois de cèdre",
    },
    sizes: [
      { size: "10 ML", price: 80, available: true },
      { size: "20 ML", price: 150, available: true },
    ],
    featured: true,
    bestseller: true,
  },
  {
    id: "2",
    slug: "sauvage",
    name: "Sauvage",
    brand: "Dior",
    category: "Homme",
    description: "La fraîcheur brute de la bergamote de Calabre s'unit à la profondeur d'un accord boisé puissant et noble.",
    image: "/images/perfums/perfume-sauvage.webp",
    notes: {
      top: "Bergamote de Calabre, poivre",
      heart: "Poivre de Sichuan, lavande, géranium",
      base: "Ambroxan, cèdre, labdanum",
    },
    sizes: [
      { size: "10 ML", price: 85, available: true },
      { size: "20 ML", price: 160, available: true },
    ],
    featured: true,
    bestseller: true,
  },
  {
    id: "3",
    slug: "le-beau-paradise-garden",
    name: "Le Beau Paradise Garden",
    brand: "Jean Paul Gaultier",
    category: "Homme",
    description: "Une tentation tropicale aquatique et boisée, mêlant la fraîcheur vibrante à la sensualité solaire de la noix de coco.",
    image: "/images/perfums/perfume-jeanPaul-paradise.webp",
    notes: {
      top: "Notes aquatiques, menthe, gingembre vert",
      heart: "Noix de coco, figue verte, sel marin",
      base: "Bois de santal, fève tonka",
    },
    sizes: [
      { size: "10 ML", price: 90, available: true },
      { size: "20 ML", price: 170, available: true },
    ],
    featured: true,
    bestseller: true,
  },
  {
    id: "4",
    slug: "scandal-pour-homme",
    name: "Scandal Pour Homme",
    brand: "Jean Paul Gaultier",
    category: "Homme",
    description: "Une onde de choc boisée orientale et énergisante, mariant le caramel brun addictif à la sauge sclarée et au vétiver.",
    image: "/images/perfums/perfume-jeanPaul-scandal.webp",
    notes: {
      top: "Sauge sclarée, mandarine",
      heart: "Caramel brun, fève tonka",
      base: "Vétiver",
    },
    sizes: [
      { size: "10 ML", price: 85, available: true },
      { size: "20 ML", price: 160, available: true },
    ],
    featured: true,
    bestseller: true,
  },
  {
    id: "5",
    slug: "red-temptation",
    name: "Red Temptation",
    brand: "Zara",
    category: "Femme",
    description: "Un sillage ambré et lumineux aux accents d'ambre gris et de safran, intense sans jamais perdre son élégance.",
    image: "/images/perfums/perfume-zara.webp",
    notes: {
      top: "Safran, orange amère, coriandre",
      heart: "Jasmin, praline",
      base: "Ambre gris, mousse de chêne, bois de cèdre",
    },
    sizes: [
      { size: "10 ML", price: 35, available: true },
      { size: "20 ML", price: 65, available: true },
    ],
    featured: true,
    bestseller: true,
  },
  {
    id: "6",
    slug: "bleu-de-chanel",
    name: "Bleu de Chanel",
    brand: "Chanel",
    category: "Homme",
    description: "Une composition boisée aromatique, à la fois élégante, fraîche et résolument libre.",
    image: "/images/perfums/perfume-sauvage.webp",
    notes: {
      top: "Agrumes, menthe, baies roses",
      heart: "Gingembre, jasmin, muscade",
      base: "Bois de cèdre, santal, encens",
    },
    sizes: [
      { size: "10 ML", price: 100, available: true },
      { size: "20 ML", price: 185, available: true },
    ],
    featured: false,
    bestseller: false,
  },
  {
    id: "7",
    slug: "baccarat-rouge-540",
    name: "Baccarat Rouge 540",
    brand: "Maison Francis Kurkdjian",
    category: "Mixte",
    description: "Une signature aérienne et ambrée, reconnaissable entre mille, à la diffusion exceptionnelle.",
    image: "/images/perfums/perfume-zara.webp",
    notes: {
      top: "Safran, jasmin Grandiflorum",
      heart: "Ambre gris",
      base: "Bois ambré, résine de cèdre",
    },
    sizes: [
      { size: "10 ML", price: 160, available: true },
      { size: "20 ML", price: 300, available: true },
    ],
    featured: false,
    bestseller: false,
  },
  {
    id: "8",
    slug: "y-eau-de-parfum",
    name: "Y Eau de Parfum",
    brand: "Yves Saint Laurent",
    category: "Homme",
    description: "L'équilibre vibrant entre la fraîcheur des aromates et la sensualité du bois.",
    image: "/images/perfums/perfume-strong.webp",
    notes: {
      top: "Pomme, gingembre, bergamote",
      heart: "Sauge, baies de genièvre, géranium",
      base: "Vétiver, fève tonka, oliban",
    },
    sizes: [
      { size: "10 ML", price: 85, available: true },
      { size: "20 ML", price: 160, available: true },
    ],
    featured: false,
    bestseller: false,
  },
]

export const getProduct = (slug: string) => products.find((product) => product.slug === slug)
