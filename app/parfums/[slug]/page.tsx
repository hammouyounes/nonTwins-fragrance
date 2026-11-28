import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { getProductBySlugFromDB, getProductsFromDB } from "@/lib/products"
import { ProductDetail } from "@/components/product-detail"

export const dynamic = "force-dynamic"
export const revalidate = 0
export const dynamicParams = true

export async function generateStaticParams() {
  const products = await getProductsFromDB()
  return products.map((product) => ({ slug: product.slug }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const product = await getProductBySlugFromDB(slug)
  return product
    ? {
        title: `${product.name} — Décant ${product.brand} | nonTwins`,
        description: `Découvrez ${product.name} de ${product.brand} en format décant. Parfum authentique, prix en DH.`,
      }
    : { title: "Parfum introuvable | nonTwins" }
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const product = await getProductBySlugFromDB(slug)

  if (!product) {
    notFound()
  }

  return <ProductDetail product={product} />
}
