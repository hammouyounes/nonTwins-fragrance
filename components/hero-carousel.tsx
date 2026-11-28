"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import Image from "next/image"
import Link from "next/link"
import { ChevronLeft, ChevronRight, ArrowRight, ArrowDown } from "lucide-react"

export interface HeroSlide {
  id: string
  eyebrow: string
  title: string
  titleEmphasis: string
  description: string
  primaryCta: {
    label: string
    href: string
  }
  secondaryCta: {
    label: string
    href: string
  }
  imageDesktop: string
  imageMobile: string
  imageAlt: string
}

const slides: HeroSlide[] = [
  {
    id: "decouverte",
    eyebrow: "L'art du parfum, autrement",
    title: "Le luxe du parfum,",
    titleEmphasis: "à votre portée.",
    description: "Découvrez vos parfums de créateurs préférés en format décant 10 et 20 ML. L'essence des grandes maisons, dans le format qui vous ressemble.",
    primaryCta: {
      label: "Découvrir nos parfums",
      href: "/parfums",
    },
    secondaryCta: {
      label: "En savoir plus",
      href: "#histoire",
    },
    imageDesktop: "/images/hero/hero1.webp",
    imageMobile: "/images/hero/mobile/hero1-mobile.webp",
    imageAlt: "Flacon de parfum et vaporisateur décant dans une composition minimaliste",
  },
  {
    id: "collection",
    eyebrow: "Sélection d'exception",
    title: "Des fragrances rares,",
    titleEmphasis: "en toute liberté.",
    description: "De Baccarat Rouge à Bleu de Chanel. Testez, portez et changez de signature sans vous engager sur un flacon complet.",
    primaryCta: {
      label: "Explorer la collection",
      href: "/parfums",
    },
    secondaryCta: {
      label: "Nos bestsellers",
      href: "/parfums",
    },
    imageDesktop: "/images/hero/hero2.webp",
    imageMobile: "/images/hero/mobile/hero2-mobile.webp",
    imageAlt: "Collection de parfums authentiques décantés",
  },
  {
    id: "authenticite",
    eyebrow: "Authenticité & Savoir-faire",
    title: "L'exception dans",
    titleEmphasis: "chaque goutte.",
    description: "100% fragrances authentiques prélevées à la commande au Maroc avec un soin artisanal absolu. Livraison rapide partout au Royaume.",
    primaryCta: {
      label: "Commander nos décants",
      href: "/parfums",
    },
    secondaryCta: {
      label: "Notre histoire",
      href: "#histoire",
    },
    imageDesktop: "/images/hero/hero3.webp",
    imageMobile: "/images/hero/mobile/hero3-mobile.webp",
    imageAlt: "Vaporisateurs décants préparés avec soin",
  },
]

const SLIDE_DURATION = 5000

export function HeroCarousel() {
  const [current, setCurrent] = useState(0)
  const touchStartX = useRef<number | null>(null)

  const nextSlide = useCallback(() => {
    setCurrent((prev) => (prev + 1) % slides.length)
  }, [])

  const prevSlide = useCallback(() => {
    setCurrent((prev) => (prev - 1 + slides.length) % slides.length)
  }, [])

  const goToSlide = (index: number) => {
    setCurrent(index)
  }

  // Automatic slide transition every SLIDE_DURATION ms
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrent((prev) => (prev + 1) % slides.length)
    }, SLIDE_DURATION)

    return () => clearInterval(timer)
  }, [current])

  // Keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowLeft") {
      prevSlide()
    } else if (e.key === "ArrowRight") {
      nextSlide()
    }
  }

  // Touch gesture support for mobile swiping
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX
  }

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return
    const diff = touchStartX.current - e.changedTouches[0].clientX
    if (diff > 50) {
      nextSlide()
    } else if (diff < -50) {
      prevSlide()
    }
    touchStartX.current = null
  }

  return (
    <section
      className="hero-slider"
      aria-label="Carrousel de présentation nonTwins"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onKeyDown={handleKeyDown}
      tabIndex={0}
    >
      {slides.map((slide, index) => {
        const isActive = index === current
        return (
          <div
            key={slide.id}
            className={`hero-slide ${isActive ? "active" : ""}`}
            aria-hidden={!isActive}
          >
            {/* Background Images: Desktop & Mobile with Overlay */}
            <div className="hero-slide-bg">
              <Image
                src={slide.imageDesktop}
                alt={slide.imageAlt}
                fill
                priority={index === 0}
                sizes="(max-width: 700px) 0vw, 100vw"
                className="hero-slide-img hero-img-desktop"
              />
              <Image
                src={slide.imageMobile}
                alt={slide.imageAlt}
                fill
                priority={index === 0}
                sizes="(max-width: 700px) 100vw, 0vw"
                className="hero-slide-img hero-img-mobile"
              />
              <div className="hero-slide-overlay" />
            </div>

            {/* Slide Content Over Background */}
            <div className="hero-slide-content">
              <div className="hero-slide-inner">
                <span className="hero-slide-eyebrow">{slide.eyebrow}</span>
                <h1 className="hero-slide-title">
                  {slide.title}
                  <br />
                  <em>{slide.titleEmphasis}</em>
                </h1>
                <p className="hero-slide-desc">{slide.description}</p>
                <div className="hero-slide-buttons">
                  <Link
                    href={slide.primaryCta.href}
                    className="button hero-btn-primary"
                  >
                    {slide.primaryCta.label} <ArrowRight size={16} />
                  </Link>
                  {slide.secondaryCta.href.startsWith("#") ? (
                    <a
                      href={slide.secondaryCta.href}
                      className="button hero-btn-secondary"
                    >
                      {slide.secondaryCta.label} <ArrowDown size={14} />
                    </a>
                  ) : (
                    <Link
                      href={slide.secondaryCta.href}
                      className="button hero-btn-secondary"
                    >
                      {slide.secondaryCta.label}
                    </Link>
                  )}
                </div>
              </div>
            </div>
          </div>
        )
      })}

      {/* Prev / Next navigation buttons */}
      <button
        type="button"
        className="hero-nav-btn prev"
        onClick={prevSlide}
        aria-label="Slide précédente"
      >
        <ChevronLeft size={22} />
      </button>
      <button
        type="button"
        className="hero-nav-btn next"
        onClick={nextSlide}
        aria-label="Slide suivante"
      >
        <ChevronRight size={22} />
      </button>

      {/* Bottom pagination & counter */}
      <div className="hero-pagination">
        <span className="hero-counter">
          0{current + 1} <span className="counter-sep">/</span> 0{slides.length}
        </span>
        <div className="hero-dots">
          {slides.map((_, i) => (
            <button
              key={`${i}-${i === current ? current : "idle"}`}
              type="button"
              className={`hero-dot ${i === current ? "active" : ""}`}
              onClick={() => goToSlide(i)}
              aria-label={`Aller à la slide ${i + 1}`}
              aria-current={i === current ? "true" : undefined}
            />
          ))}
        </div>
      </div>
    </section>
  )
}
