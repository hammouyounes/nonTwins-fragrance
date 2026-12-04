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

  const categoryCards = [
    {
      index: "01",
      title: "Collection",
      subtitle: "Tous nos parfums",
      href: "/parfums",
      image: "/images/categories/categorie-collection.webp",
      count: allProducts.length,
    },
    {
      index: "02",
      title: "Homme",
      subtitle: "Sillages de caractère",
      href: "/parfums?categorie=Homme",
      image: "/images/categories/categorie-homme.webp",
      count: allProducts.filter((p) => p.category?.toLowerCase() === "homme").length,
    },
    {
      index: "03",
      title: "Femme",
      subtitle: "Signatures singulières",
      href: "/parfums?categorie=Femme",
      image: "/images/categories/categoris-femme.webp",
      count: allProducts.filter((p) => p.category?.toLowerCase() === "femme").length,
    },
    {
      index: "04",
      title: "Packs",
      subtitle: "Duos & coffrets",
      href: "/parfums?categorie=Packs",
      image: "/images/categories/packs-bg.webp",
      count: allProducts.filter(
        (p) =>
          p.productType === "pack" || p.category?.toLowerCase() === "packs"
      ).length,
    },
  ]

  return (
    <main>
      <HeroCarousel />
      <section
        aria-label="Catégories de parfums"
        className="px-[5.5%] md:px-[7%] lg:px-[9.5%] pt-10 pb-2"
      >
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
          {categoryCards.map((cat) => (
            <Link
              key={cat.title}
              href={cat.href}
              className="group relative overflow-hidden rounded-xl aspect-[3/4] sm:aspect-[2/3] flex flex-col justify-between p-4 sm:p-5 border border-[#eae7e1] bg-[#171716]"
            >
              <Image
                src={cat.image}
                alt={cat.title}
                fill
                sizes="(max-width: 1024px) 50vw, 25vw"
                className="object-cover object-center transition-transform duration-500 group-hover:scale-105"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-black/25 transition-opacity duration-300 group-hover:from-black/85"
              />

              <div className="relative z-10 flex items-center justify-between">
                <span className="text-[10px] font-medium tracking-[0.16em] text-[#dfcaa7]">
                  {cat.index}
                </span>
                <ArrowUpRight
                  size={16}
                  className="text-white/80 group-hover:text-white group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform"
                />
              </div>

              <div className="relative z-10">
                <h2 className="font-serif text-xl sm:text-2xl font-normal text-white leading-tight">
                  {cat.title}
                </h2>
                <div className="flex items-center justify-between gap-2 mt-1">
                  <span className="text-[11px] text-white/80">
                    {cat.subtitle}
                  </span>
                  <span className="text-[10px] text-[#dfcaa7] font-medium shrink-0">
                    {cat.count}
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>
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
