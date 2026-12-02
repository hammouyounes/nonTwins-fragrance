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
} from "lucide-react"
import { createBrowserClient } from "@/lib/supabase/client"
import { formatPrice } from "@/lib/products"
import { toast } from "sonner"

export interface OrderItemRecord {
  id: string
  order_id: string
  product_id?: string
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
  customer_notes?: string | null
  subtotal: number
  discount_total: number
  total_price: number
  status: "new" | "confirmed" | "preparing" | "shipped" | "delivered" | "cancelled" | string
  payment_status: string
  created_at: string
  order_items?: OrderItemRecord[]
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

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<OrderRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [searchQuery, setSearchQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null)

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

  // Filtered orders list
  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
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

      return matchesSearch && matchesStatus
    })
  }, [orders, searchQuery, statusFilter])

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

      {/* Toolbar: Search & Filter */}
      <div className="bg-white rounded-xl border border-[#eae7e1] p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 shadow-xs">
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
            className="w-full pl-10 pr-4 py-2 rounded-lg border border-[#dfddd7] bg-[#faf9f7] text-xs text-[#171716] placeholder:text-[#99948a] focus:outline-none focus:border-[#171716] focus:bg-white transition-all"
          />
        </div>

        {/* Filter by Status */}
        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-[#dfddd7] bg-white text-xs text-[#171716] focus:outline-none focus:border-[#171716] cursor-pointer"
          >
            <option value="all">Tous les statuts ({orders.length})</option>
            <option value="new">Nouvelles</option>
            <option value="confirmed">Confirmées</option>
            <option value="preparing">En préparation</option>
            <option value="shipped">Expédiées</option>
            <option value="delivered">Livrées</option>
            <option value="cancelled">Annulées</option>
          </select>
        </div>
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
                        <div className="space-y-0.5">
                          <p className="text-[11px] text-[#403e39] leading-relaxed truncate" title={order.delivery_address}>
                            {order.delivery_address}
                          </p>
                          {order.customer_notes && (
                            <p className="text-[10px] text-[#8c8982] italic truncate" title={`Note: ${order.customer_notes}`}>
                              « {order.customer_notes} »
                            </p>
                          )}
                        </div>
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
                        <div className="relative inline-block">
                          <select
                            disabled={isUpdating}
                            value={order.status}
                            onChange={(e) =>
                              handleUpdateStatus(order.id, e.target.value)
                            }
                            className={`px-2.5 py-1 rounded-full text-[10px] font-semibold uppercase tracking-wider border cursor-pointer focus:outline-none transition-all ${
                              statusStyle.bg
                            } ${statusStyle.text} ${statusStyle.border} ${
                              isUpdating ? "opacity-50 pointer-events-none" : ""
                            }`}
                          >
                            <option value="new">Nouvelle</option>
                            <option value="confirmed">Confirmée</option>
                            <option value="preparing">En préparation</option>
                            <option value="shipped">Expédiée</option>
                            <option value="delivered">Livrée</option>
                            <option value="cancelled">Annulée</option>
                          </select>
                          {isUpdating && (
                            <Loader2
                              size={12}
                              className="animate-spin absolute right-2 top-1/2 -translate-y-1/2 text-[#171716]"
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

            {selectedOrder.customer_notes && (
              <div className="p-3 bg-[#faf6ee] rounded-lg border border-[#f0e8d5] text-xs text-[#8a7250]">
                <strong>Note du client :</strong> {selectedOrder.customer_notes}
              </div>
            )}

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
    </div>
  )
}
