"use client"

import { useState, useEffect, useCallback, useMemo } from "react"
import Link from "next/link"
import {
  ShoppingBag,
  Search,
  RefreshCw,
  Clock,
  Phone,
  MapPin,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ExternalLink,
  MessageCircle,
  Truck,
  Package,
  X,
  Plus,
  Pencil,
  Trash2,
  AlertTriangle,
} from "lucide-react"
import { createBrowserClient } from "@/lib/supabase/client"
import { formatPrice } from "@/lib/products"
import { toast } from "sonner"
import { SelectField, type SelectOption } from "@/components/ui/select-field"

export interface OrderItemRecord {
  id: string
  order_id: string
  product_id?: string
  product_variant_id?: string
  product_name: string
  brand?: string
  size_ml: number
  quantity: number
  unit_price: number
  subtotal: number
}

export interface OrderRecord {
  id: string
  order_number: string
  customer_name: string
  customer_phone: string
  delivery_address: string
  subtotal: number
  discount_total: number
  total_price: number
  status: "new" | "confirmed" | "preparing" | "shipped" | "delivered" | "cancelled" | string
  payment_status: string
  created_at: string
  order_items?: OrderItemRecord[]
}

interface CatalogVariant {
  id: string
  size_ml: number
  price: number
  stock_quantity: number
}

interface CatalogProduct {
  id: string
  name: string
  brand: string
  product_variants: CatalogVariant[]
}

interface DraftOrderItem {
  product_id: string
  variant_id: string
  quantity: number
}

const STATUS_CONFIG: Record<
  string,
  { label: string; bg: string; text: string; border: string }
> = {
  new: {
    label: "Nouvelle",
    bg: "bg-[#eff6ff]",
    text: "text-[#1d4ed8]",
    border: "border-[#bfdbfe]",
  },
  confirmed: {
    label: "Confirmée",
    bg: "bg-[#f5f3ff]",
    text: "text-[#6d28d9]",
    border: "border-[#ddd6fe]",
  },
  preparing: {
    label: "En préparation",
    bg: "bg-[#fffbeb]",
    text: "text-[#b45309]",
    border: "border-[#fde68a]",
  },
  shipped: {
    label: "Expédiée",
    bg: "bg-[#f0fdf4]",
    text: "text-[#15803d]",
    border: "border-[#bbf7d0]",
  },
  delivered: {
    label: "Livrée",
    bg: "bg-[#ecfdf5]",
    text: "text-[#047857]",
    border: "border-[#a7f3d0]",
  },
  cancelled: {
    label: "Annulée",
    bg: "bg-[#fef2f2]",
    text: "text-[#b91c1c]",
    border: "border-[#fecaca]",
  },
}

const ORDER_STATUS_OPTIONS: SelectOption[] = Object.entries(STATUS_CONFIG).map(
  ([value, cfg]) => ({
    value,
    label: cfg.label,
    dotClassName: `${cfg.bg} ${cfg.border}`,
  })
)

const CREATE_ORDER_STATUS_OPTIONS: SelectOption[] = ORDER_STATUS_OPTIONS.filter(
  (opt) => opt.value !== "cancelled"
)

const PAYMENT_STATUS_OPTIONS: SelectOption[] = [
  { value: "paid", label: "Payée" },
  { value: "unpaid", label: "Non payée" },
]

const PAYMENT_FILTER_OPTIONS: SelectOption[] = [
  { value: "all", label: "Tous paiements" },
  { value: "paid", label: "Payées" },
  { value: "unpaid", label: "Non payées" },
  { value: "refunded", label: "Remboursées" },
]

const DATE_FILTER_OPTIONS: SelectOption[] = [
  { value: "all", label: "Toutes les dates" },
  { value: "today", label: "Aujourd'hui" },
  { value: "7d", label: "7 derniers jours" },
  { value: "30d", label: "30 derniers jours" },
]

const SORT_OPTIONS: SelectOption[] = [
  { value: "newest", label: "Plus récentes" },
  { value: "oldest", label: "Plus anciennes" },
  { value: "total_desc", label: "Montant décroissant" },
  { value: "total_asc", label: "Montant croissant" },
]

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<OrderRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [searchQuery, setSearchQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")
  const [paymentFilter, setPaymentFilter] = useState("all")
  const [dateFilter, setDateFilter] = useState("all")
  const [sortBy, setSortBy] = useState("newest")
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null)

  // Catalog products for manual offline order creation
  const [catalogProducts, setCatalogProducts] = useState<CatalogProduct[]>([])
  const [catalogLoading, setCatalogLoading] = useState(false)

  // Create offline order modal state
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [creatingOrder, setCreatingOrder] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const [newCustomerName, setNewCustomerName] = useState("")
  const [newCustomerPhone, setNewCustomerPhone] = useState("")
  const [newDeliveryAddress, setNewDeliveryAddress] = useState("")
  const [newStatus, setNewStatus] = useState("confirmed")
  const [newPaymentStatus, setNewPaymentStatus] = useState("paid")
  const [newDiscount, setNewDiscount] = useState("0")
  const [newItems, setNewItems] = useState<DraftOrderItem[]>([])

  // Edit order modal state
  const [editingOrder, setEditingOrder] = useState<OrderRecord | null>(null)
  const [savingEdit, setSavingEdit] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)
  const [editCustomerName, setEditCustomerName] = useState("")
  const [editCustomerPhone, setEditCustomerPhone] = useState("")
  const [editDeliveryAddress, setEditDeliveryAddress] = useState("")
  const [editStatus, setEditStatus] = useState("new")
  const [editPaymentStatus, setEditPaymentStatus] = useState("unpaid")
  const [editTotalPrice, setEditTotalPrice] = useState("")
  const [editItems, setEditItems] = useState<DraftOrderItem[]>([])

  // Delete order modal state
  const [deletingOrder, setDeletingOrder] = useState<OrderRecord | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  const supabase = createBrowserClient()

  const fetchOrders = useCallback(
    async (isManual = false) => {
      if (isManual) setRefreshing(true)
      else setLoading(true)
      setError(null)

      try {
        const { data, error: fetchErr } = await supabase
          .from("orders")
          .select(
            `
            *,
            order_items (
              id,
              order_id,
              product_id,
              product_variant_id,
              product_name,
              brand,
              size_ml,
              quantity,
              unit_price,
              subtotal
            )
          `
          )
          .order("created_at", { ascending: false })

        if (fetchErr) throw fetchErr

        setOrders(data || [])
        if (isManual) {
          toast.success("Commandes actualisées avec succès")
        }
      } catch (err: any) {
        const msg =
          err?.message || "Impossible de charger les commandes depuis la base de données."
        setError(msg)
        if (isManual) {
          toast.error("Échec de l'actualisation : " + msg)
        }
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [supabase]
  )

  useEffect(() => {
    fetchOrders()
  }, [fetchOrders])

  // Update order status in Supabase
  const handleUpdateStatus = async (orderId: string, newStatus: string) => {
    setUpdatingId(orderId)

    // Optimistic UI update
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status: newStatus } : o))
    )

    try {
      const { error: updateErr } = await supabase
        .from("orders")
        .update({
          status: newStatus,
          updated_at: new Date().toISOString(),
        })
        .eq("id", orderId)

      if (updateErr) throw updateErr

      const statusLabel = STATUS_CONFIG[newStatus]?.label || newStatus
      toast.success(`Statut de la commande mis à jour en « ${statusLabel} »`)
    } catch (err: any) {
      // Revert on failure
      fetchOrders()
      toast.error("Erreur lors de la mise à jour du statut : " + err.message)
    } finally {
      setUpdatingId(null)
    }
  }

  const loadCatalogProducts = useCallback(async () => {
    if (catalogProducts.length > 0) return catalogProducts
    setCatalogLoading(true)
    try {
      const { data, error: prodErr } = await supabase
        .from("products")
        .select(
          `
          id,
          name,
          brand,
          product_variants (
            id,
            size_ml,
            price,
            stock_quantity
          )
        `
        )
        .order("name", { ascending: true })

      if (prodErr) throw prodErr

      const validProducts = ((data || []) as CatalogProduct[]).filter(
        (p) => Array.isArray(p.product_variants) && p.product_variants.length > 0
      )
      setCatalogProducts(validProducts)
      return validProducts
    } catch (err: any) {
      toast.error("Impossible de charger les parfums : " + (err?.message || "Erreur"))
      return []
    } finally {
      setCatalogLoading(false)
    }
  }, [catalogProducts, supabase])

  const openCreateModal = async () => {
    setCreateError(null)
    setNewCustomerName("")
    setNewCustomerPhone("")
    setNewDeliveryAddress("")
    setNewStatus("confirmed")
    setNewPaymentStatus("paid")
    setNewDiscount("0")
    setIsCreateOpen(true)

    const loaded = await loadCatalogProducts()
    if (loaded.length > 0) {
      const firstProd = loaded[0]
      const firstVar = firstProd.product_variants[0]
      setNewItems([
        {
          product_id: firstProd.id,
          variant_id: firstVar.id,
          quantity: 1,
        },
      ])
    } else {
      setNewItems([])
    }
  }

  const handleAddDraftItem = () => {
    if (catalogProducts.length === 0) return
    const firstProd = catalogProducts[0]
    const firstVar = firstProd.product_variants[0]
    setNewItems((prev) => [
      ...prev,
      { product_id: firstProd.id, variant_id: firstVar.id, quantity: 1 },
    ])
  }

  const handleUpdateDraftItem = (
    index: number,
    patch: Partial<DraftOrderItem>
  ) => {
    setNewItems((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item
        if (patch.product_id && patch.product_id !== item.product_id) {
          const prod = catalogProducts.find((p) => p.id === patch.product_id)
          const firstVar = prod?.product_variants[0]
          return {
            product_id: patch.product_id,
            variant_id: firstVar?.id || "",
            quantity: item.quantity,
          }
        }
        return { ...item, ...patch }
      })
    )
  }

  const handleRemoveDraftItem = (index: number) => {
    setNewItems((prev) => prev.filter((_, idx) => idx !== index))
  }

  const draftSubtotal = useMemo(() => {
    return newItems.reduce((sum, item) => {
      const prod = catalogProducts.find((p) => p.id === item.product_id)
      const variant = prod?.product_variants.find((v) => v.id === item.variant_id)
      const unitPrice = Number(variant?.price || 0)
      return sum + unitPrice * Math.max(1, item.quantity || 1)
    }, 0)
  }, [newItems, catalogProducts])

  const draftTotal = useMemo(() => {
    const disc = Math.max(0, Number(newDiscount) || 0)
    return Math.max(0, draftSubtotal - Math.min(disc, draftSubtotal))
  }, [draftSubtotal, newDiscount])

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault()
    setCreateError(null)
    setCreatingOrder(true)

    try {
      const response = await fetch("/api/admin/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_name: newCustomerName.trim(),
          customer_phone: newCustomerPhone.trim(),
          delivery_address: newDeliveryAddress.trim(),
          status: newStatus,
          payment_status: newPaymentStatus,
          discount_total: Math.max(0, Number(newDiscount) || 0),
          items: newItems,
        }),
      })

      const data = await response.json()
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Erreur lors de la création de la commande.")
      }

      setOrders((prev) => [data.order, ...prev])
      setIsCreateOpen(false)
      toast.success(`Commande ${data.order.order_number} créée avec succès`)
    } catch (err: any) {
      setCreateError(err?.message || "Impossible de créer la commande.")
    } finally {
      setCreatingOrder(false)
    }
  }

  const computeDraftSubtotal = (
    itemsList: DraftOrderItem[],
    productsList: CatalogProduct[]
  ) =>
    itemsList.reduce((sum, item) => {
      const prod = productsList.find((p) => p.id === item.product_id)
      const variant = prod?.product_variants.find((v) => v.id === item.variant_id)
      return sum + Number(variant?.price || 0) * Math.max(1, item.quantity || 1)
    }, 0)

  const openEditModal = async (order: OrderRecord) => {
    setEditError(null)
    setEditingOrder(order)
    setEditCustomerName(order.customer_name || "")
    setEditCustomerPhone(order.customer_phone || "")
    setEditDeliveryAddress(order.delivery_address || "")
    setEditStatus(order.status || "new")
    setEditPaymentStatus(order.payment_status || "unpaid")
    setEditTotalPrice(String(order.total_price ?? 0))

    const loaded = await loadCatalogProducts()
    const mappedItems: DraftOrderItem[] = (order.order_items || [])
      .map((oi) => {
        const matchedProd =
          loaded.find((p) => p.id === oi.product_id) ||
          loaded.find(
            (p) =>
              p.name.toLowerCase().trim() ===
              (oi.product_name || "").toLowerCase().trim()
          )
        if (!matchedProd) return null
        const matchedVar =
          matchedProd.product_variants.find(
            (v) => v.id === oi.product_variant_id
          ) ||
          matchedProd.product_variants.find(
            (v) => Number(v.size_ml) === Number(oi.size_ml)
          ) ||
          matchedProd.product_variants[0]
        if (!matchedVar) return null
        return {
          product_id: matchedProd.id,
          variant_id: matchedVar.id,
          quantity: Math.max(1, Number(oi.quantity) || 1),
        }
      })
      .filter((x): x is DraftOrderItem => x !== null)

    setEditItems(mappedItems)
  }

  const handleAddEditItem = () => {
    if (catalogProducts.length === 0) return
    const firstProd = catalogProducts[0]
    const firstVar = firstProd.product_variants[0]
    const next = [
      ...editItems,
      { product_id: firstProd.id, variant_id: firstVar.id, quantity: 1 },
    ]
    setEditItems(next)
    setEditTotalPrice(String(computeDraftSubtotal(next, catalogProducts)))
  }

  const handleUpdateEditItem = (
    index: number,
    patch: Partial<DraftOrderItem>
  ) => {
    const next = editItems.map((item, idx) => {
      if (idx !== index) return item
      if (patch.product_id && patch.product_id !== item.product_id) {
        const prod = catalogProducts.find((p) => p.id === patch.product_id)
        const firstVar = prod?.product_variants[0]
        return {
          product_id: patch.product_id,
          variant_id: firstVar?.id || "",
          quantity: item.quantity,
        }
      }
      return { ...item, ...patch }
    })
    setEditItems(next)
    setEditTotalPrice(String(computeDraftSubtotal(next, catalogProducts)))
  }

  const handleRemoveEditItem = (index: number) => {
    const next = editItems.filter((_, idx) => idx !== index)
    setEditItems(next)
    setEditTotalPrice(String(computeDraftSubtotal(next, catalogProducts)))
  }

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingOrder) return
    setEditError(null)
    setSavingEdit(true)

    try {
      const response = await fetch(`/api/admin/orders/${editingOrder.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_name: editCustomerName.trim(),
          customer_phone: editCustomerPhone.trim(),
          delivery_address: editDeliveryAddress.trim(),
          status: editStatus,
          payment_status: editPaymentStatus,
          total_price: Number(editTotalPrice),
          ...(editItems.length > 0 ? { items: editItems } : {}),
        }),
      })

      const data = await response.json()
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Erreur lors de la modification de la commande.")
      }

      setOrders((prev) =>
        prev.map((o) => (o.id === editingOrder.id ? data.order : o))
      )
      if (selectedOrder?.id === editingOrder.id) {
        setSelectedOrder(data.order)
      }
      setEditingOrder(null)
      toast.success(`Commande ${data.order.order_number} mise à jour`)
    } catch (err: any) {
      setEditError(err?.message || "Impossible de modifier la commande.")
    } finally {
      setSavingEdit(false)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deletingOrder) return
    setIsDeleting(true)

    try {
      const response = await fetch(`/api/admin/orders/${deletingOrder.id}`, {
        method: "DELETE",
      })
      const data = await response.json()
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Erreur lors de la suppression.")
      }

      setOrders((prev) => prev.filter((o) => o.id !== deletingOrder.id))
      if (selectedOrder?.id === deletingOrder.id) {
        setSelectedOrder(null)
      }
      toast.success(`Commande ${deletingOrder.order_number} supprimée`)
      setDeletingOrder(null)
    } catch (err: any) {
      toast.error(err?.message || "Impossible de supprimer la commande.")
    } finally {
      setIsDeleting(false)
    }
  }

  const hasActiveFilters =
    searchQuery.trim() !== "" ||
    statusFilter !== "all" ||
    paymentFilter !== "all" ||
    dateFilter !== "all" ||
    sortBy !== "newest"

  const resetFilters = () => {
    setSearchQuery("")
    setStatusFilter("all")
    setPaymentFilter("all")
    setDateFilter("all")
    setSortBy("newest")
  }

  // Filtered and sorted orders list
  const filteredOrders = useMemo(() => {
    const now = new Date()
    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    ).getTime()
    const sevenDaysAgo = now.getTime() - 7 * 24 * 60 * 60 * 1000
    const thirtyDaysAgo = now.getTime() - 30 * 24 * 60 * 60 * 1000

    const filtered = orders.filter((order) => {
      const query = searchQuery.toLowerCase().trim()
      const matchesSearch =
        !query ||
        order.order_number?.toLowerCase().includes(query) ||
        order.customer_name?.toLowerCase().includes(query) ||
        order.customer_phone?.toLowerCase().includes(query) ||
        order.delivery_address?.toLowerCase().includes(query) ||
        (order.order_items || []).some((item) =>
          item.product_name?.toLowerCase().includes(query)
        )

      const matchesStatus =
        statusFilter === "all" || order.status === statusFilter

      const matchesPayment =
        paymentFilter === "all" || order.payment_status === paymentFilter

      let matchesDate = true
      if (dateFilter !== "all") {
        const createdMs = new Date(order.created_at).getTime()
        if (dateFilter === "today") {
          matchesDate = createdMs >= startOfToday
        } else if (dateFilter === "7d") {
          matchesDate = createdMs >= sevenDaysAgo
        } else if (dateFilter === "30d") {
          matchesDate = createdMs >= thirtyDaysAgo
        }
      }

      return matchesSearch && matchesStatus && matchesPayment && matchesDate
    })

    return [...filtered].sort((a, b) => {
      if (sortBy === "oldest") {
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      }
      if (sortBy === "total_desc") {
        return (Number(b.total_price) || 0) - (Number(a.total_price) || 0)
      }
      if (sortBy === "total_asc") {
        return (Number(a.total_price) || 0) - (Number(b.total_price) || 0)
      }
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    })
  }, [orders, searchQuery, statusFilter, paymentFilter, dateFilter, sortBy])

  // Statistics summaries
  const stats = useMemo(() => {
    const total = orders.length
    const newCount = orders.filter((o) => o.status === "new").length
    const deliveredCount = orders.filter((o) => o.status === "delivered").length
    const totalRevenue = orders
      .filter((o) => o.status !== "cancelled")
      .reduce((sum, o) => sum + (Number(o.total_price) || 0), 0)

    return { total, newCount, deliveredCount, totalRevenue }
  }, [orders])

  return (
    <div className="space-y-6 font-sans">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#eae7e1] pb-6">
        <div>
          <span className="text-[10px] uppercase font-semibold tracking-[0.2em] text-[#a78e6e]">
            Gestion Commerciale
          </span>
          <h1 className="font-serif text-2xl lg:text-3xl font-normal text-[#171716] mt-0.5">
            Commandes Directes & WhatsApp
          </h1>
          <p className="text-xs text-[#777672] mt-1">
            Consultez les commandes enregistrées dans la base de données et gérez leur statut de livraison.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={openCreateModal}
            className="px-4 py-2.5 rounded-lg bg-[#171716] hover:bg-[#2b2a27] text-white text-xs font-medium flex items-center gap-2 transition-colors shadow-xs cursor-pointer"
          >
            <Plus size={15} className="text-[#dfcaa7]" />
            <span className="text-white">Ajouter commande</span>
          </button>

          <button
            type="button"
            onClick={() => fetchOrders(true)}
            disabled={loading || refreshing}
            className="p-2.5 rounded-lg border border-[#dfddd7] bg-white hover:bg-[#faf9f7] text-[#55534e] hover:text-[#171716] transition-colors disabled:opacity-50 cursor-pointer"
            title="Rafraîchir les commandes"
            aria-label="Rafraîchir"
          >
            <RefreshCw
              size={15}
              className={refreshing ? "animate-spin text-[#a78e6e]" : ""}
            />
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-4 rounded-xl border border-[#eae7e1] shadow-xs space-y-1">
          <span className="text-[10px] uppercase tracking-wider text-[#8c8982] font-semibold">
            Total Commandes
          </span>
          <p className="font-serif text-2xl text-[#171716]">{stats.total}</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-[#eae7e1] shadow-xs space-y-1">
          <span className="text-[10px] uppercase tracking-wider text-[#1d4ed8] font-semibold">
            Nouvelles (À traiter)
          </span>
          <p className="font-serif text-2xl text-[#1d4ed8]">{stats.newCount}</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-[#eae7e1] shadow-xs space-y-1">
          <span className="text-[10px] uppercase tracking-wider text-[#059669] font-semibold">
            Livrées avec succès
          </span>
          <p className="font-serif text-2xl text-[#059669]">
            {stats.deliveredCount}
          </p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-[#eae7e1] shadow-xs space-y-1">
          <span className="text-[10px] uppercase tracking-wider text-[#a78e6e] font-semibold">
            Chiffre d&apos;Affaires
          </span>
          <p className="font-serif text-xl sm:text-2xl text-[#171716]">
            {formatPrice(stats.totalRevenue)}
          </p>
        </div>
      </div>

      {/* Toolbar: Search & Filters */}
      <div className="bg-white rounded-xl border border-[#eae7e1] p-4 space-y-3 shadow-xs">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          {/* Search */}
          <div className="relative flex-1">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#99948a] pointer-events-none"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher par N° commande, client, téléphone, ville, parfum..."
              className="w-full h-9 pl-10 pr-4 py-2 rounded-lg border border-[#dfddd7] bg-[#faf9f7] text-xs text-[#171716] placeholder:text-[#99948a] focus:outline-none focus:border-[#171716] focus:bg-white transition-all"
            />
          </div>

          {/* Filters & Sort */}
          <div className="flex flex-wrap items-center gap-2">
            <SelectField
              value={statusFilter}
              onValueChange={setStatusFilter}
              options={[
                { value: "all", label: `Tous les statuts (${orders.length})` },
                { value: "new", label: "Nouvelles" },
                { value: "confirmed", label: "Confirmées" },
                { value: "preparing", label: "En préparation" },
                { value: "shipped", label: "Expédiées" },
                { value: "delivered", label: "Livrées" },
                { value: "cancelled", label: "Annulées" },
              ]}
              label="Statut"
              ariaLabel="Filtrer par statut"
              triggerClassName="min-w-[160px]"
            />

            <SelectField
              value={paymentFilter}
              onValueChange={setPaymentFilter}
              options={PAYMENT_FILTER_OPTIONS}
              label="Paiement"
              ariaLabel="Filtrer par paiement"
              triggerClassName="min-w-[140px]"
            />

            <SelectField
              value={dateFilter}
              onValueChange={setDateFilter}
              options={DATE_FILTER_OPTIONS}
              label="Période"
              ariaLabel="Filtrer par période"
              triggerClassName="min-w-[145px]"
            />

            <SelectField
              value={sortBy}
              onValueChange={setSortBy}
              options={SORT_OPTIONS}
              label="Trier par"
              ariaLabel="Trier les commandes"
              triggerClassName="min-w-[155px]"
            />
          </div>
        </div>

        {hasActiveFilters && (
          <div className="flex items-center justify-between pt-2 border-t border-[#f2f0eb] text-[11px] text-[#706e68]">
            <span>
              Affichage de <strong className="text-[#171716]">{filteredOrders.length}</strong> sur{" "}
              <strong className="text-[#171716]">{orders.length}</strong> commande(s)
            </span>
            <button
              type="button"
              onClick={resetFilters}
              className="text-[#a78e6e] hover:text-[#171716] font-medium flex items-center gap-1 cursor-pointer"
            >
              <X size={13} /> Réinitialiser les filtres
            </button>
          </div>
        )}
      </div>

      {/* Error State */}
      {error && (
        <div className="p-4 rounded-xl bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <AlertCircle size={16} className="text-[#dc2626]" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchOrders(true)}
            className="px-3 py-1 bg-white border border-[#fca5a5] rounded text-xs text-[#991b1b] hover:bg-[#fef2f2] transition-colors cursor-pointer"
          >
            Réessayer
          </button>
        </div>
      )}

      {/* Orders Table */}
      <div className="bg-white rounded-xl border border-[#eae7e1] overflow-hidden shadow-xs">
        {loading ? (
          <div className="p-16 text-center space-y-3">
            <div className="w-9 h-9 border-2 border-[#171716] border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs text-[#706e68]">
              Chargement des commandes depuis Supabase...
            </p>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="p-14 text-center space-y-3 max-w-md mx-auto">
            <div className="w-12 h-12 rounded-full bg-[#faf8f5] border border-[#edeae3] mx-auto flex items-center justify-center text-[#99948a]">
              <ShoppingBag size={22} />
            </div>
            <h3 className="font-serif text-lg text-[#171716]">
              {orders.length === 0
                ? "Aucune commande pour le moment"
                : "Aucune commande ne correspond à votre recherche"}
            </h3>
            <p className="text-xs text-[#706e68]">
              {orders.length === 0
                ? "Dès qu'un client passe commande via le site web, elle apparaîtra instantanément ici."
                : "Essayez de modifier votre recherche ou de réinitialiser vos filtres."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#faf9f7] border-b border-[#eae7e1] text-[10px] uppercase font-bold tracking-wider text-[#171716]">
                <tr>
                  <th scope="col" className="py-3.5 px-4 font-bold text-[#171716]">
                    N° Commande & Date
                  </th>
                  <th scope="col" className="py-3.5 px-4 font-bold text-[#171716]">
                    Client & Téléphone
                  </th>
                  <th scope="col" className="py-3.5 px-4 font-bold text-[#171716]">
                    Adresse de livraison
                  </th>
                  <th scope="col" className="py-3.5 px-4 font-bold text-[#171716]">
                    Articles
                  </th>
                  <th scope="col" className="py-3.5 px-4 font-bold text-[#171716]">
                    Total
                  </th>
                  <th scope="col" className="py-3.5 px-4 font-bold text-[#171716]">
                    Statut
                  </th>
                  <th scope="col" className="py-3.5 px-4 text-right font-bold text-[#171716]">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f2f0eb]">
                {filteredOrders.map((order) => {
                  const dateStr = new Date(order.created_at).toLocaleDateString(
                    "fr-FR",
                    {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    }
                  )
                  const statusStyle =
                    STATUS_CONFIG[order.status] || STATUS_CONFIG.new
                  const isUpdating = updatingId === order.id

                  // Formatted phone for WhatsApp link
                  const cleanPhone = order.customer_phone.replace(/\D/g, "")
                  const waNumber = cleanPhone.startsWith("0")
                    ? "212" + cleanPhone.slice(1)
                    : cleanPhone

                  return (
                    <tr
                      key={order.id}
                      className="hover:bg-[#fcfbfa] transition-colors"
                    >
                      {/* Order Number & Date */}
                      <td className="py-3.5 px-4">
                        <div className="space-y-1">
                          <span className="font-mono font-semibold text-[#171716] text-xs">
                            {order.order_number}
                          </span>
                          <p className="text-[10px] text-[#706e68] flex items-center gap-1">
                            <Clock size={11} className="text-[#a78e6e]" />
                            {dateStr}
                          </p>
                        </div>
                      </td>

                      {/* Customer Info */}
                      <td className="py-3.5 px-4">
                        <div className="space-y-1">
                          <p className="font-medium text-[#171716]">
                            {order.customer_name}
                          </p>
                          <a
                            href={`tel:${order.customer_phone}`}
                            className="text-[11px] text-[#706e68] hover:text-[#171716] flex items-center gap-1"
                          >
                            <Phone size={11} />
                            <span>{order.customer_phone}</span>
                          </a>
                        </div>
                      </td>

                      {/* Delivery Address */}
                      <td className="py-3.5 px-4 max-w-xs">
                        <p className="text-[11px] text-[#403e39] leading-relaxed truncate" title={order.delivery_address}>
                          {order.delivery_address}
                        </p>
                      </td>

                      {/* Order Items */}
                      <td className="py-3.5 px-4">
                        <div className="space-y-1">
                          {(order.order_items || []).slice(0, 2).map((item) => (
                            <div
                              key={item.id}
                              className="text-[11px] text-[#403e39]"
                            >
                              <strong>{item.quantity}×</strong> {item.product_name}{" "}
                              <span className="text-[#8c8982]">({item.size_ml} ml)</span>
                            </div>
                          ))}
                          {(order.order_items || []).length > 2 && (
                            <span className="text-[10px] text-[#a78e6e] font-medium">
                              +{(order.order_items || []).length - 2} autre(s) article(s)
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Total */}
                      <td className="py-3.5 px-4 font-serif font-medium text-sm text-[#171716]">
                        {formatPrice(order.total_price)}
                      </td>

                      {/* Status Selector */}
                      <td className="py-3.5 px-4">
                        <div className="relative inline-flex items-center gap-1.5">
                          <SelectField
                            disabled={isUpdating}
                            size="sm"
                            value={order.status}
                            onValueChange={(value) =>
                              handleUpdateStatus(order.id, value)
                            }
                            options={ORDER_STATUS_OPTIONS}
                            label="Statut"
                            ariaLabel={`Statut de ${order.order_number}`}
                            triggerClassName={`min-w-[140px] ${
                              isUpdating ? "opacity-50 pointer-events-none" : ""
                            }`}
                          />
                          {isUpdating && (
                            <Loader2
                              size={12}
                              className="animate-spin text-[#171716] shrink-0"
                            />
                          )}
                        </div>
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* WhatsApp Customer */}
                          <a
                            href={`https://wa.me/${waNumber}?text=${encodeURIComponent(
                              `Bonjour ${order.customer_name} !\nConcernant votre commande ${order.order_number} chez nonTwins d'un montant de ${order.total_price} DH :\n`
                            )}`}
                            target="_blank"
                            rel="noreferrer"
                            className="p-2 rounded-lg text-[#059669] hover:bg-[#ecfdf5] transition-colors cursor-pointer"
                            title="Contacter le client sur WhatsApp"
                            aria-label={`WhatsApp ${order.customer_name}`}
                          >
                            <MessageCircle size={17} />
                          </a>

                          {/* Quick Inspect Details */}
                          <button
                            type="button"
                            onClick={() => setSelectedOrder(order)}
                            className="p-2 rounded-lg text-[#8c8982] hover:text-[#171716] hover:bg-[#eae8e3] transition-colors cursor-pointer"
                            title="Voir les détails complets de la commande"
                            aria-label="Voir la commande"
                          >
                            <ExternalLink size={17} />
                          </button>

                          {/* Edit Order */}
                          <button
                            type="button"
                            onClick={() => openEditModal(order)}
                            className="p-2 rounded-lg text-[#8c8982] hover:text-[#171716] hover:bg-[#eae8e3] transition-colors cursor-pointer"
                            title="Modifier la commande"
                            aria-label={`Modifier ${order.order_number}`}
                          >
                            <Pencil size={17} />
                          </button>

                          {/* Delete Order */}
                          <button
                            type="button"
                            onClick={() => setDeletingOrder(order)}
                            className="p-2 rounded-lg text-[#b91c1c] hover:bg-[#fef2f2] transition-colors cursor-pointer"
                            title="Supprimer la commande"
                            aria-label={`Supprimer ${order.order_number}`}
                          >
                            <Trash2 size={17} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* DETAIL MODAL / INSPECT ORDER */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-lg w-full border border-[#eae7e1] shadow-2xl p-6 space-y-5 animate-in zoom-in-95 duration-150 font-sans">
            <div className="flex items-start justify-between pb-3 border-b border-[#f2f0eb]">
              <div>
                <span className="text-[10px] uppercase font-semibold tracking-wider text-[#a78e6e]">
                  Détail de la commande
                </span>
                <h3 className="font-mono text-lg font-bold text-[#171716]">
                  {selectedOrder.order_number}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="p-1.5 rounded-lg text-[#8c8982] hover:text-[#171716] hover:bg-[#faf9f7] transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Customer Details */}
            <div className="grid grid-cols-2 gap-3 p-3.5 bg-[#faf9f7] rounded-xl border border-[#eae7e1] text-xs">
              <div>
                <span className="text-[10px] uppercase text-[#8c8982] font-semibold block">
                  Client
                </span>
                <p className="font-semibold text-[#171716] mt-0.5">
                  {selectedOrder.customer_name}
                </p>
                <p className="text-[#706e68]">{selectedOrder.customer_phone}</p>
              </div>

              <div>
                <span className="text-[10px] uppercase text-[#8c8982] font-semibold block">
                  Livraison
                </span>
                <p className="text-[#171716] mt-0.5 leading-relaxed">
                  {selectedOrder.delivery_address}
                </p>
              </div>
            </div>

            {/* Articles List */}
            <div className="space-y-2">
              <span className="text-[10px] uppercase tracking-wider font-semibold text-[#8c8982] block">
                Articles commandés
              </span>
              <div className="divide-y divide-[#f2f0eb] border border-[#f2f0eb] rounded-xl overflow-hidden max-h-48 overflow-y-auto">
                {(selectedOrder.order_items || []).map((item) => (
                  <div
                    key={item.id}
                    className="p-3 flex items-center justify-between text-xs"
                  >
                    <div>
                      <p className="font-semibold text-[#171716]">
                        {item.product_name}
                      </p>
                      <p className="text-[11px] text-[#706e68]">
                        Contenance: {item.size_ml} ml · Quantité: {item.quantity}
                      </p>
                    </div>
                    <strong className="font-serif text-[#171716]">
                      {formatPrice(item.subtotal)}
                    </strong>
                  </div>
                ))}
              </div>
            </div>

            {/* Total */}
            <div className="flex items-center justify-between pt-3 border-t border-[#f2f0eb] text-sm">
              <span className="font-semibold text-[#171716]">
                Montant total (Cash on delivery)
              </span>
              <span className="font-serif text-lg font-bold text-[#171716]">
                {formatPrice(selectedOrder.total_price)}
              </span>
            </div>

            {/* Footer Buttons */}
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="px-4 py-2 rounded-lg bg-[#171716] text-white text-xs font-medium hover:bg-[#2b2a27] transition-colors cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CREATE OFFLINE ORDER MODAL */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-xl w-full border border-[#eae7e1] shadow-2xl overflow-hidden my-8 animate-in zoom-in-95 duration-150 font-sans">
            <div className="px-6 pt-5 pb-4 border-b border-[#f2f0eb] flex items-start justify-between">
              <div>
                <span className="text-[10px] uppercase font-semibold tracking-[0.2em] text-[#a78e6e]">
                  Commande Hors-Ligne
                </span>
                <h3 className="font-serif text-xl text-[#171716] mt-0.5">
                  Ajouter une commande manuelle
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="p-1.5 rounded-lg text-[#8c8982] hover:text-[#171716] hover:bg-[#faf9f7] transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateOrder} className="p-6 space-y-4">
              {createError && (
                <div className="p-3 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] text-xs flex items-center gap-2">
                  <AlertCircle size={15} className="text-[#dc2626] shrink-0" />
                  <span>{createError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#403e39]">
                    Nom du client <span className="text-[#b91c1c]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={newCustomerName}
                    onChange={(e) => setNewCustomerName(e.target.value)}
                    placeholder="Ex: Yassine Bennani"
                    className="w-full px-3 py-2 rounded-lg border border-[#dfddd7] bg-white text-xs text-[#171716] focus:outline-none focus:border-[#171716]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#403e39]">
                    Téléphone <span className="text-[#b91c1c]">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    value={newCustomerPhone}
                    onChange={(e) => setNewCustomerPhone(e.target.value)}
                    placeholder="Ex: 06 12 34 56 78"
                    className="w-full px-3 py-2 rounded-lg border border-[#dfddd7] bg-white text-xs text-[#171716] focus:outline-none focus:border-[#171716]"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#403e39]">
                  Adresse / Lieu de vente <span className="text-[#b91c1c]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={newDeliveryAddress}
                  onChange={(e) => setNewDeliveryAddress(e.target.value)}
                  placeholder="Ex: Vente directe / Boutique, ou Casablanca Maarif..."
                  className="w-full px-3 py-2 rounded-lg border border-[#dfddd7] bg-white text-xs text-[#171716] focus:outline-none focus:border-[#171716]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#403e39]">
                    Statut
                  </label>
                  <SelectField
                    value={newStatus}
                    onValueChange={setNewStatus}
                    options={CREATE_ORDER_STATUS_OPTIONS}
                    label="Statut"
                    triggerClassName="w-full"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#403e39]">
                    Paiement
                  </label>
                  <SelectField
                    value={newPaymentStatus}
                    onValueChange={setNewPaymentStatus}
                    options={PAYMENT_STATUS_OPTIONS}
                    label="Paiement"
                    triggerClassName="w-full"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#403e39]">
                    Remise (DH)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={newDiscount}
                    onChange={(e) => setNewDiscount(e.target.value)}
                    className="w-full h-9 px-3 py-2 rounded-lg border border-[#dfddd7] bg-white text-xs text-[#171716] focus:outline-none focus:border-[#171716]"
                  />
                </div>
              </div>

              {/* Order Items */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-[#403e39]">
                    Articles <span className="text-[#b91c1c]">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={handleAddDraftItem}
                    disabled={catalogLoading || catalogProducts.length === 0}
                    className="text-[11px] font-medium text-[#a78e6e] hover:text-[#171716] flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Plus size={13} /> Ajouter un article
                  </button>
                </div>

                {catalogLoading ? (
                  <div className="p-4 text-center text-xs text-[#706e68] bg-[#faf9f7] rounded-xl border border-[#eae7e1]">
                    Chargement du catalogue...
                  </div>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {newItems.map((item, index) => {
                      const prod = catalogProducts.find(
                        (p) => p.id === item.product_id
                      )
                      const variants = prod?.product_variants || []
                      const productOptions: SelectOption[] = catalogProducts.map(
                        (p) => ({
                          value: p.id,
                          label: p.name,
                        })
                      )
                      const variantOptions: SelectOption[] = variants.map((v) => ({
                        value: v.id,
                        label: `${v.size_ml} ml — ${formatPrice(v.price)}`,
                      }))
                      return (
                        <div
                          key={index}
                          className="grid grid-cols-12 gap-2 items-center p-2.5 rounded-xl bg-[#faf9f7] border border-[#eae7e1]"
                        >
                          <div className="col-span-5">
                            <SelectField
                              size="sm"
                              value={item.product_id}
                              onValueChange={(value) =>
                                handleUpdateDraftItem(index, {
                                  product_id: value,
                                })
                              }
                              options={productOptions}
                              label="Parfum"
                              placeholder="Choisir un parfum"
                              triggerClassName="w-full"
                            />
                          </div>

                          <div className="col-span-4">
                            <SelectField
                              size="sm"
                              value={item.variant_id}
                              onValueChange={(value) =>
                                handleUpdateDraftItem(index, {
                                  variant_id: value,
                                })
                              }
                              options={variantOptions}
                              label="Format"
                              placeholder="Format"
                              triggerClassName="w-full"
                            />
                          </div>

                          <input
                            type="number"
                            min={1}
                            max={20}
                            value={item.quantity}
                            onChange={(e) =>
                              handleUpdateDraftItem(index, {
                                quantity: Math.max(
                                  1,
                                  Math.min(20, Number(e.target.value) || 1)
                                ),
                              })
                            }
                            className="col-span-2 h-8 px-2 py-1.5 rounded-lg border border-[#dfddd7] bg-white text-xs text-center text-[#171716]"
                          />

                          <button
                            type="button"
                            onClick={() => handleRemoveDraftItem(index)}
                            disabled={newItems.length <= 1}
                            className="col-span-1 p-1.5 text-[#b91c1c] hover:bg-[#fef2f2] rounded-lg disabled:opacity-30 cursor-pointer flex justify-center"
                            title="Retirer"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-[#f2f0eb] text-sm">
                <span className="text-xs text-[#706e68]">Total calculé</span>
                <span className="font-serif text-lg font-bold text-[#171716]">
                  {formatPrice(draftTotal)}
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-4 py-2 rounded-lg border border-[#dfddd7] bg-white text-[#55534e] text-xs font-medium hover:bg-[#faf9f7] cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={creatingOrder || newItems.length === 0}
                  className="px-4 py-2 rounded-lg bg-[#171716] hover:bg-[#2b2a27] text-white text-xs font-medium flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  {creatingOrder ? (
                    <>
                      <Loader2 size={14} className="animate-spin text-[#dfcaa7]" />
                      <span className="text-white">Enregistrement...</span>
                    </>
                  ) : (
                    <span className="text-white">Créer la commande</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT ORDER MODAL */}
      {editingOrder && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-lg w-full border border-[#eae7e1] shadow-2xl overflow-hidden my-8 animate-in zoom-in-95 duration-150 font-sans">
            <div className="px-6 pt-5 pb-4 border-b border-[#f2f0eb] flex items-start justify-between">
              <div>
                <span className="text-[10px] uppercase font-semibold tracking-[0.2em] text-[#a78e6e]">
                  Modifier la commande
                </span>
                <h3 className="font-mono text-lg font-bold text-[#171716] mt-0.5">
                  {editingOrder.order_number}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingOrder(null)}
                className="p-1.5 rounded-lg text-[#8c8982] hover:text-[#171716] hover:bg-[#faf9f7] transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-6 space-y-4">
              {editError && (
                <div className="p-3 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] text-xs flex items-center gap-2">
                  <AlertCircle size={15} className="text-[#dc2626] shrink-0" />
                  <span>{editError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#403e39]">
                    Nom du client <span className="text-[#b91c1c]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={editCustomerName}
                    onChange={(e) => setEditCustomerName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#dfddd7] bg-white text-xs text-[#171716] focus:outline-none focus:border-[#171716]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#403e39]">
                    Téléphone <span className="text-[#b91c1c]">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    value={editCustomerPhone}
                    onChange={(e) => setEditCustomerPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#dfddd7] bg-white text-xs text-[#171716] focus:outline-none focus:border-[#171716]"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#403e39]">
                  Adresse de livraison <span className="text-[#b91c1c]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={editDeliveryAddress}
                  onChange={(e) => setEditDeliveryAddress(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#dfddd7] bg-white text-xs text-[#171716] focus:outline-none focus:border-[#171716]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#403e39]">
                    Statut
                  </label>
                  <SelectField
                    value={editStatus}
                    onValueChange={setEditStatus}
                    options={ORDER_STATUS_OPTIONS}
                    label="Statut"
                    triggerClassName="w-full"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#403e39]">
                    Paiement
                  </label>
                  <select
                    value={editPaymentStatus}
                    onChange={(e) => setEditPaymentStatus(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#dfddd7] bg-white text-xs text-[#171716] focus:outline-none focus:border-[#171716]"
                  >
                    <option value="unpaid">Non payée</option>
                    <option value="paid">Payée</option>
                    <option value="refunded">Remboursée</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#403e39]">
                    Total (DH)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={editTotalPrice}
                    onChange={(e) => setEditTotalPrice(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#dfddd7] bg-white text-xs text-[#171716] focus:outline-none focus:border-[#171716]"
                  />
                </div>
              </div>

              {/* Editable Order Items */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-[#403e39]">
                    Articles commandés <span className="text-[#b91c1c]">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={handleAddEditItem}
                    disabled={catalogLoading || catalogProducts.length === 0}
                    className="text-[11px] font-medium text-[#a78e6e] hover:text-[#171716] flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Plus size={13} /> Ajouter un article
                  </button>
                </div>

                {catalogLoading ? (
                  <div className="p-4 text-center text-xs text-[#706e68] bg-[#faf9f7] rounded-xl border border-[#eae7e1]">
                    Chargement du catalogue...
                  </div>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {editItems.map((item, index) => {
                      const prod = catalogProducts.find(
                        (p) => p.id === item.product_id
                      )
                      const variants = prod?.product_variants || []
                      return (
                        <div
                          key={index}
                          className="grid grid-cols-12 gap-2 items-center p-2.5 rounded-xl bg-[#faf9f7] border border-[#eae7e1]"
                        >
                          <select
                            value={item.product_id}
                            onChange={(e) =>
                              handleUpdateEditItem(index, {
                                product_id: e.target.value,
                              })
                            }
                            className="col-span-5 px-2.5 py-1.5 rounded-lg border border-[#dfddd7] bg-white text-xs text-[#171716]"
                          >
                            {catalogProducts.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name}
                              </option>
                            ))}
                          </select>

                          <select
                            value={item.variant_id}
                            onChange={(e) =>
                              handleUpdateEditItem(index, {
                                variant_id: e.target.value,
                              })
                            }
                            className="col-span-4 px-2.5 py-1.5 rounded-lg border border-[#dfddd7] bg-white text-xs text-[#171716]"
                          >
                            {variants.map((v) => (
                              <option key={v.id} value={v.id}>
                                {v.size_ml} ml — {formatPrice(v.price)}
                              </option>
                            ))}
                          </select>

                          <input
                            type="number"
                            min={1}
                            max={20}
                            value={item.quantity}
                            onChange={(e) =>
                              handleUpdateEditItem(index, {
                                quantity: Math.max(
                                  1,
                                  Math.min(20, Number(e.target.value) || 1)
                                ),
                              })
                            }
                            className="col-span-2 px-2 py-1.5 rounded-lg border border-[#dfddd7] bg-white text-xs text-center text-[#171716]"
                          />

                          <button
                            type="button"
                            onClick={() => handleRemoveEditItem(index)}
                            disabled={editItems.length <= 1}
                            className="col-span-1 p-1.5 text-[#b91c1c] hover:bg-[#fef2f2] rounded-lg disabled:opacity-30 cursor-pointer flex justify-center"
                            title="Retirer"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#f2f0eb]">
                <button
                  type="button"
                  onClick={() => setEditingOrder(null)}
                  className="px-4 py-2 rounded-lg border border-[#dfddd7] bg-white text-[#55534e] text-xs font-medium hover:bg-[#faf9f7] cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-4 py-2 rounded-lg bg-[#171716] hover:bg-[#2b2a27] text-white text-xs font-medium flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  {savingEdit ? (
                    <>
                      <Loader2 size={14} className="animate-spin text-[#dfcaa7]" />
                      <span className="text-white">Enregistrement...</span>
                    </>
                  ) : (
                    <span className="text-white">Enregistrer</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE ORDER CONFIRMATION MODAL */}
      {deletingOrder && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-md w-full border border-[#eae7e1] shadow-2xl p-6 space-y-4 animate-in zoom-in-95 duration-150 font-sans">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-[#fef2f2] border border-[#fecaca] flex items-center justify-center text-[#dc2626] shrink-0">
                <AlertTriangle size={20} />
              </div>
              <div>
                <h3 className="font-serif text-lg text-[#171716]">
                  Supprimer la commande ?
                </h3>
                <p className="text-xs text-[#706e68] mt-1 leading-relaxed">
                  Vous êtes sur le point de supprimer définitivement la commande{" "}
                  <strong className="font-mono text-[#171716]">
                    {deletingOrder.order_number}
                  </strong>{" "}
                  de <strong>{deletingOrder.customer_name}</strong>. Cette action
                  est irréversible.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeletingOrder(null)}
                className="px-4 py-2 rounded-lg border border-[#dfddd7] bg-white text-[#55534e] text-xs font-medium hover:bg-[#faf9f7] cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-lg bg-[#dc2626] hover:bg-[#b91c1c] text-white text-xs font-medium flex items-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {isDeleting ? (
                  <>
                    <Loader2 size={14} className="animate-spin text-white" />
                    <span className="text-white">Suppression...</span>
                  </>
                ) : (
                  <span className="text-white">Supprimer</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
