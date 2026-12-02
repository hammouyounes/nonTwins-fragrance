import Image from "next/image"
import Link from "next/link"
import { ArrowRight, ArrowUpRight } from "lucide-react"
import { getProductsFromDB } from "@/lib/products"
import { ProductCard, SectionHeading } from "@/components/storefront"
import { HeroCarousel } from "@/components/hero-carousel"

export const dynamic = "force-dynamic"
export const revalidate = 0

export default async function HomePage() {
  const allProducts = await getProductsFromDB()

  // Prioritize featured/bestseller products, fallback to first 4
  const featured = allProducts.filter((p) => p.bestseller || p.featured)
  const displayProducts = (featured.length > 0 ? featured : allProducts).slice(0, 4)

  return (
    <main>
      <HeroCarousel />
      <section className="bestsellers section-pad">
        <SectionHeading
          eyebrow="Sélection nonTwins"
          title="Les incontournables."
          link="/parfums"
        />
        <div className="product-grid">
          {displayProducts.map((p, i) => (
            <ProductCard key={p.id} product={p} index={i} />
          ))}
        </div>
      </section>
      <section className="marquee-strip">
        <span>LES GRANDES MAISONS</span>
        <span className="marquee-dot" />
        <span>VOS FORMATS PRÉFÉRÉS</span>
        <span className="marquee-dot" />
        <span>UNE AUTHENTICITÉ SANS COMPROMIS</span>
      </section>
      <section className="collections section-pad">
        <div className="collection-intro">
          <span className="eyebrow">Trouvez votre sillage</span>
          <h2>
            Une fragrance
            <br />
            pour chaque <em>vous.</em>
          </h2>
          <p>Parce que le parfum est une signature, pas une occasion.</p>
        </div>
        <div className="collection-list">
          <Link href="/parfums?categorie=Homme">
            <span>01</span>
            <span>Pour lui</span>
            <span>Des sillages de caractère</span>
            <ArrowUpRight />
          </Link>
          <Link href="/parfums?categorie=Femme">
            <span>02</span>
            <span>Pour elle</span>
            <span>Des signatures singulières</span>
            <ArrowUpRight />
          </Link>
          <Link href="/parfums?categorie=Mixte">
            <span>03</span>
            <span>Mixtes</span>
            <span>Au-delà des étiquettes</span>
            <ArrowUpRight />
          </Link>
          <Link href="/parfums?categorie=Packs">
            <span>04</span>
            <span>Packs</span>
            <span>Des duos &amp; coffrets exclusifs</span>
            <ArrowUpRight />
          </Link>
        </div>
      </section>
      <section className="story" id="histoire">
        <div className="story-image">
          <Image
            src="/images/hero-perfume.png"
            alt="Détail de vaporisateur de parfum présenté sur pierre claire"
            fill
            sizes="(max-width: 800px) 100vw, 50vw"
          />
        </div>
        <div className="story-copy">
          <span className="eyebrow">Le geste nonTwins</span>
          <h2>
            L&apos;exception
            <br />
            dans <em>chaque goutte.</em>
          </h2>
          <p>
            Les plus belles fragrances ne devraient pas rester derrière une vitrine.
            Nous sélectionnons des parfums authentiques et les proposons en formats décant,
            pour vous laisser le plaisir de découvrir, d&apos;essayer et de choisir librement.
          </p>
          <p>Chaque vaporisateur est préparé avec soin. La même signature, une liberté nouvelle.</p>
          <Link className="text-link" href="/parfums">
            Notre sélection <ArrowUpRight size={15} />
          </Link>
        </div>
      </section>
      <section className="closing-cta">
        <span className="eyebrow">Votre prochaine signature</span>
        <h2>
          Votre prochain parfum préféré
          <br />
          vous <em>attend.</em>
        </h2>
        <Link className="button button-light" href="/parfums">
          Explorer la collection <ArrowRight size={16} />
        </Link>
        <span className="cta-mark">n.</span>
      </section>
    </main>
  )
}
