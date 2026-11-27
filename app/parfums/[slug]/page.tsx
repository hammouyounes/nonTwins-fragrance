import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { getProduct, products } from "@/lib/products"
import { ProductDetail } from "@/components/product-detail"

export function generateStaticParams(){return products.map(product=>({slug:product.slug}))}
export async function generateMetadata({params}:{params:Promise<{slug:string}>}):Promise<Metadata>{const {slug}=await params;const product=getProduct(slug);return product?{title:`${product.name} — Décant ${product.brand} | nonTwins`,description:`Découvrez ${product.name} de ${product.brand} en décant 10 ou 20 ML. Parfum authentique, prix en DH.`}:{title:"Parfum introuvable | nonTwins"}}
export default async function ProductPage({params}:{params:Promise<{slug:string}>}){const {slug}=await params;const product=getProduct(slug);if(!product)notFound();return <ProductDetail product={product}/>}
