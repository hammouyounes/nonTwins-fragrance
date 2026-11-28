export type SizeOption = { size: "10 ML" | "20 ML"; price: number; available: boolean }
export type Product = {
  id: string
  slug: string
  name: string
  brand: string
  category: "Homme" | "Femme" | "Mixte"
  description: string
  image: string
  notes: { top: string; heart: string; base: string }
  sizes: SizeOption[]
  featured?: boolean
  bestseller?: boolean
}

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
export const formatPrice = (price: number) => `${price} DH`
