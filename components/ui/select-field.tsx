"use client"

import * as React from "react"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { cn } from "@/lib/utils"

export interface SelectOption {
  value: string
  label: string
  dotClassName?: string
  disabled?: boolean
}

export interface SelectFieldProps {
  value: string
  onValueChange: (value: string) => void
  options: SelectOption[]
  label?: string
  placeholder?: string
  disabled?: boolean
  size?: "sm" | "default"
  triggerClassName?: string
  contentClassName?: string
  ariaLabel?: string
}

/**
 * Reusable styled Select wrapper built on shadcn/Base UI Select primitives.
 */
export function SelectField({
  value,
  onValueChange,
  options,
  label,
  placeholder = "Sélectionner...",
  disabled = false,
  size = "default",
  triggerClassName,
  contentClassName,
  ariaLabel,
}: SelectFieldProps) {
  const selected = options.find((opt) => opt.value === value)

  return (
    <Select
      disabled={disabled}
      value={value}
      onValueChange={(nextValue) => {
        if (nextValue !== null) {
          onValueChange(nextValue)
        }
      }}
    >
      <SelectTrigger
        size={size}
        aria-label={ariaLabel}
        className={cn(triggerClassName)}
      >
        <SelectValue placeholder={placeholder}>
          {selected ? (
            selected.dotClassName ? (
              <span className="inline-flex items-center gap-2">
                <span
                  className={cn("size-2 rounded-full border", selected.dotClassName)}
                />
                <span>{selected.label}</span>
              </span>
            ) : (
              selected.label
            )
          ) : (
            placeholder
          )}
        </SelectValue>
      </SelectTrigger>
      <SelectContent className={cn("min-w-[170px]", contentClassName)}>
        <SelectGroup>
          {label && <SelectLabel>{label}</SelectLabel>}
          {options.map((option) => (
            <SelectItem
              key={option.value}
              value={option.value}
              disabled={option.disabled}
            >
              {option.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}
