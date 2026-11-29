"use client"

import { Toaster } from "sonner"
import { X } from "lucide-react"

export function AdminToaster() {
  return (
    <Toaster
      position="bottom-right"
      richColors
      closeButton
      duration={3000}
      icons={{
        close: <X size={12} strokeWidth={2.5} className="text-[#171716]" />,
      }}
      style={
        {
          "--width": "300px",
        } as React.CSSProperties
      }
      toastOptions={{
        className: "font-sans text-xs border rounded-xl shadow-lg relative overflow-hidden",
        style: {
          fontFamily: "var(--sans), sans-serif",
          maxWidth: "310px",
        },
      }}
    />
  )
}
