import { Suspense } from "react"
import { getProductsFromDB } from "@/lib/products"
import { CatalogClient } from "@/components/catalog-client"

export const dynamic = "force-dynamic"
export const revalidate = 0

export default async function PerfumesPage() {
  const products = await getProductsFromDB()

  return (
    <Suspense
      fallback={
        <main className="catalog-page">
          <p className="eyebrow">La collection nonTwins</p>
          <div className="py-20 text-center text-sm text-[#777672]">
            Chargement de la collection...
          </div>
        </main>
      }
    >
      <CatalogClient initialProducts={products} />
    </Suspense>
  )
}
