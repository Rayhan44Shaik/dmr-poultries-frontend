// src/modules/orders/components/OrdersCommon.tsx
// Small shared visual pieces for the Orders module (badges, loading /
// empty / error states, icon actions). Styling reuses the existing
// operations design system classes — no new visual language.
// Deliberately NO dashboard-style KPI cards: this is an operational
// table page, and summaries live in compact bars inside each workflow.

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  uiOptionHighlightClass,
  uiOptionHighlightInteractionClass,
  uiSearchInputWithClearClass,
} from "../../../shared/ui/uiTokens";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  CloudOff,
  Inbox,
  Lock,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import {
  opsEmptyStateClass,
  opsPrimaryButtonClass,
} from "../../../shared/ui/operationsStyles";
import { DatePicker } from "../../../components/common/DatePicker";
import {
  addLocalDays,
  formatCollectionDeadline,
  isCollectionAutoClosed,
} from "../utils/ordersUtils";
import type { OrdersT } from "../i18n/ordersI18n";

// ─── Status badge ────────────────────────────────────────────────────────────

const STATUS_TONES: Record<string, string> = {
  Assigned: "bg-slate-100 text-slate-600 border-slate-200",
  "In Progress": "bg-sky-50 text-sky-700 border-sky-200",
  Completed: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Delivered: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Pending: "bg-amber-50 text-amber-700 border-amber-200",
  Entered: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Draft: "bg-slate-100 text-slate-600 border-slate-200",
  "Awaiting assignment": "bg-sky-50 text-sky-700 border-sky-200",
  "Partial assignment": "bg-amber-50 text-amber-700 border-amber-200",
  "Part Assigned": "bg-amber-50 text-amber-700 border-amber-300",
  "Pending for Assign": "bg-sky-50 text-sky-700 border-sky-200",
  "Delivered with Difference": "bg-amber-50 text-amber-700 border-amber-300",
  "Part Delivered": "bg-amber-50 text-amber-700 border-amber-300",
  "Not Assigned": "bg-slate-100 text-slate-500 border-slate-200",
  "Not Collected": "bg-slate-100 text-slate-500 border-slate-200",
  Collected: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Complete: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Closed: "bg-slate-200 text-slate-600 border-slate-300",
  Locked: "bg-slate-200 text-slate-600 border-slate-300",
};

export function OrdersStatusBadge({
  status,
  label,
  size = "sm",
}: {
  status: string;
  label: string;
  /**
   * "md" is the taller pill Collection uses: its number boxes are 32px, and a
   * 20px badge floating beside them read like a footnote rather than a status.
   * The other Orders tables keep "sm" so their density is untouched.
   */
  size?: "sm" | "md";
}) {
  const tone =
    STATUS_TONES[status] ?? "bg-slate-100 text-slate-600 border-slate-200";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border whitespace-nowrap font-semibold ${
        size === "md"
          ? "px-3.5 py-1.5 text-[12px]"
          : "px-2.5 py-0.5 text-[11px]"
      } ${tone}`}
    >
      {label}
    </span>
  );
}

// ─── Loading skeleton ────────────────────────────────────────────────────────

export function OrdersTableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="p-4 space-y-2.5" aria-busy="true" aria-label="loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-10 animate-pulse rounded-lg bg-slate-100" />
      ))}
    </div>
  );
}

// ─── Empty state ─────────────────────────────────────────────────────────────

export function OrdersEmptyState({
  title,
  hint,
  compact = false,
}: {
  title: string;
  hint?: string;
  compact?: boolean;
}) {
  return (
    <div
      className={
        compact
          ? "px-4 py-4 text-center text-sm font-medium text-slate-500"
          : opsEmptyStateClass
      }
    >
      <div className="flex flex-col items-center justify-center gap-1.5">
        {compact ? null : (
          <div className="h-14 w-14 rounded-full bg-slate-50 flex items-center justify-center text-slate-300">
            <Inbox className="h-6 w-6" />
          </div>
        )}
        <p className="font-medium text-slate-600">{title}</p>
        {hint && <p className="text-xs text-slate-400 max-w-md">{hint}</p>}
      </div>
    </div>
  );
}

// ─── Error state with retry ──────────────────────────────────────────────────

export function OrdersErrorState({
  title,
  message,
  onRetry,
  retryLabel,
}: {
  title: string;
  message: string;
  onRetry: () => void;
  retryLabel: string;
}) {
  return (
    <div className="rounded-2xl border border-rose-200 bg-rose-50/60 px-4 py-10 text-center">
      <div className="flex flex-col items-center justify-center gap-2">
        <div className="h-14 w-14 rounded-full bg-rose-100 flex items-center justify-center text-rose-500">
          <CloudOff className="h-6 w-6" />
        </div>
        <p className="font-semibold text-rose-800 flex items-center gap-1.5">
          <AlertTriangle size={15} /> {title}
        </p>
        <p className="text-xs text-rose-600 max-w-md">{message}</p>
        <button
          type="button"
          onClick={onRetry}
          className={`${opsPrimaryButtonClass} mt-2`}
          aria-label={retryLabel}
        >
          <RefreshCw size={14} />
          {retryLabel}
        </button>
      </div>
    </div>
  );
}

// ─── Icon-only action button (tooltip + aria) ────────────────────────────────

export function OrdersIconButton({
  label,
  onClick,
  disabled,
  busy,
  children,
  tone = "slate",
  className = "",
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  busy?: boolean;
  children: React.ReactNode;
  tone?: "slate" | "emerald" | "rose" | "sky";
  className?: string;
}) {
  const tones: Record<string, string> = {
    slate:
      "border-slate-200/80 text-slate-500 hover:bg-slate-50 hover:text-slate-800",
    emerald:
      "border-emerald-200 text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700",
    rose: "border-rose-200 text-rose-500 hover:bg-rose-50 hover:text-rose-600",
    sky: "border-sky-200 text-sky-600 hover:bg-sky-50 hover:text-sky-700",
  };
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      disabled={disabled || busy}
      className={`inline-flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg border bg-white transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${tones[tone]} ${className}`}
    >
      {busy ? <RefreshCw size={14} className="animate-spin" /> : children}
    </button>
  );
}

/** Labeled action (View) — icon + text, same chrome as icon buttons. */
export function OrdersLabelButton({
  label,
  onClick,
  disabled,
  busy,
  children,
  tone = "emerald",
  className = "",
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  busy?: boolean;
  children: React.ReactNode;
  tone?: "slate" | "emerald" | "rose" | "sky";
  className?: string;
}) {
  const tones: Record<string, string> = {
    slate:
      "border-slate-200/80 text-slate-600 hover:bg-slate-50 hover:text-slate-800",
    emerald: "border-emerald-200 text-emerald-700 hover:bg-emerald-50",
    rose: "border-rose-200 text-rose-600 hover:bg-rose-50",
    sky: "border-sky-200 text-sky-700 hover:bg-sky-50",
  };
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      disabled={disabled || busy}
      className={`inline-flex h-8 flex-shrink-0 items-center gap-1 rounded-lg border bg-white px-2.5 text-[11px] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${tones[tone]} ${className}`}
    >
      {busy ? <RefreshCw size={13} className="animate-spin" /> : children}
      {label}
    </button>
  );
}

// ─── Table-level search input (compact, one per table) ─────────────────────

export function OrdersSearchInput({
  value,
  onChange,
  placeholder,
  ariaLabel,
  className = "",
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <label className={`relative block ${className}`}>
      <Search
        size={14}
        className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
        aria-hidden
      />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel ?? placeholder}
        className={uiSearchInputWithClearClass}
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-600"
          aria-label="Clear search"
          tabIndex={-1}
        >
          <X size={13} />
        </button>
      )}
    </label>
  );
}

// ─── Global operational-date selector (reuses the shared DatePicker) ────────

/**
 * ONE global date selector for the Orders module — the project's shared
 * DatePicker bound to the selected operational day: default TODAY, previous
 * operational days allowed, FUTURE DATES DISABLED (maxDate = today). No
 * Previous/Next day buttons, no date-card scroller.
 */
export function OrdersDateControl({
  day,
  today,
  onDaySelect,
  t,
  className = "",
  /** Width of the date field itself — Collection stretches it to the column. */
  fieldClassName = "w-44",
  hideDayChip = false,
}: {
  day: string;
  today: string;
  onDaySelect: (day: string) => void;
  /** Orders translator — params are needed for the auto-close deadline. */
  t: OrdersT;
  className?: string;
  fieldClassName?: string;
  /**
   * Order Collection shows the day state (TODAY / CLOSED) beside its
   * shops · boxes · birds summary instead, so it hides the chip here to keep
   * one marker per row.
   */
  hideDayChip?: boolean;
}) {
  if (!day || !today) return null;
  // Matches fetchOrdersData's ten-day selector window. The sample quarter has
  // eight order days with Sundays off, so every populated day remains reachable.
  const minDate = addLocalDays(today, -9);
  return (
    <div className={`inline-flex items-center gap-2 ${className}`}>
      <DatePicker
        value={day}
        onChange={(v) => {
          if (v && v <= today && v >= minDate) onDaySelect(v);
        }}
        minDate={minDate}
        maxDate={today}
        placeholder="DD/MM/YYYY"
        hideThisWeek
        hideClear
        hideToday
        // Full "DD/MM/YYYY" (10 chars) + calendar icon must be visible —
        // the input reserves pr-16 for the icon, so the field needs
        // ~110px of text room. w-44 guarantees no clipping/overflow, and a
        // filter grid that fills its column passes w-full instead.
        className={fieldClassName}
        data-testid="orders-date-picker"
      />
      {hideDayChip ? null : day === today ? (
        <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold tracking-wide text-emerald-700 whitespace-nowrap">
          {t("orders.today_chip")}
        </span>
      ) : isCollectionAutoClosed(day) ? (
        <span
          className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 text-[10px] font-bold text-rose-700 whitespace-nowrap"
          title={t("orders.auto_closed_note", {
            deadline: formatCollectionDeadline(day),
          })}
        >
          <Lock size={10} />
          {t("orders.closed_day")}
        </span>
      ) : null}
    </div>
  );
}

// ─── WhatsApp brand icon (proper logo, not a generic chat bubble) ──────────

/** Official WhatsApp logo path (24×24, fill = currentColor). */
export function WhatsAppIcon({
  size = 16,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      role="img"
    >
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
    </svg>
  );
}

// ─── Compact table-level filter (single select) ─────────────────────────────

/**
 * REAL dropdown (popover listbox) — replaces native <select>:
 *  - trigger shows the CURRENT selection,
 *  - opens a visible option list,
 *  - selecting an option closes the list,
 *  - click outside / Escape closes it,
 *  - keyboard accessible (Arrow keys, Home/End, Enter/Space, Escape),
 *  - the parent applies the new value, so the table reorders visibly.
 */
export function OrdersDropdown({
  value,
  onChange,
  options,
  ariaLabel,
  className = "",
  widthClass = "w-44",
}: {
  value: string;
  onChange: (v: string) => void;
  options: Array<{ value: string; label: string }>;
  ariaLabel: string;
  className?: string;
  widthClass?: string;
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listboxId = useId();
  const selected = options.find((o) => o.value === value);

  // Close on outside click.
  useEffect(() => {
    if (!open) return;
    const onDocMouseDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocMouseDown);
    return () => document.removeEventListener("mousedown", onDocMouseDown);
  }, [open]);

  // Keep the highlighted option scrolled into view.
  useEffect(() => {
    if (!open || !listRef.current) return;
    const el = listRef.current.children[activeIndex] as HTMLElement | undefined;
    el?.scrollIntoView({ block: "nearest" });
  }, [open, activeIndex]);

  const openList = (focusList: boolean) => {
    setActiveIndex(
      Math.max(
        0,
        options.findIndex((o) => o.value === value),
      ),
    );
    setOpen(true);
    if (focusList) {
      requestAnimationFrame(() => listRef.current?.focus());
    }
  };

  const select = (v: string) => {
    setOpen(false);
    if (v !== value) onChange(v);
  };

  const onTriggerKeyDown = (e: React.KeyboardEvent) => {
    if (
      e.key === "ArrowDown" ||
      e.key === "ArrowUp" ||
      e.key === "Enter" ||
      e.key === " "
    ) {
      e.preventDefault();
      openList(true);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  const onListKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => Math.min(options.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(0, i - 1));
    } else if (e.key === "Home") {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setActiveIndex(options.length - 1);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const opt = options[activeIndex];
      if (opt) select(opt.value);
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  };

  return (
    <div ref={rootRef} className={`relative inline-block ${className}`}>
      <span className="sr-only">{ariaLabel}</span>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-label={ariaLabel}
        onClick={() => (open ? setOpen(false) : openList(false))}
        onKeyDown={onTriggerKeyDown}
        className={`h-10 ${widthClass} inline-flex items-center justify-between gap-2 rounded-lg border bg-white pl-3 pr-2.5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-400 ${
          value
            ? "border-emerald-300 text-emerald-800 bg-emerald-50/50"
            : "border-slate-200 text-slate-600"
        }`}
      >
        <span className="truncate text-left">{selected?.label ?? "—"}</span>
        <ChevronDown
          size={13}
          className={`flex-shrink-0 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden
        />
      </button>
      {open && (
        <ul
          ref={listRef}
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel}
          tabIndex={-1}
          onKeyDown={onListKeyDown}
          className={`absolute right-0 z-30 mt-1 max-h-64 min-w-full overflow-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/30 ${widthClass}`}
        >
          {options.map((o, i) => (
            <li key={o.value} role="option" aria-selected={o.value === value}>
              <button
                type="button"
                tabIndex={-1}
                onClick={() => select(o.value)}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActiveIndex(i)}
                className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-semibold transition-colors ${uiOptionHighlightInteractionClass} ${
                  i === activeIndex
                    ? uiOptionHighlightClass
                    : o.value === value
                      ? "bg-emerald-50 text-emerald-800 font-bold"
                      : "text-slate-600"
                }`}
              >
                <span className="truncate">{o.label}</span>
                {o.value === value && (
                  <Check
                    size={13}
                    className="flex-shrink-0 text-emerald-600"
                    aria-hidden
                  />
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ─── Compact multi-select (cities: Vijayawada, Guntur, Hyderabad…) ─────────

export function OrdersMultiSelect({
  values,
  onChange,
  options,
  ariaLabel,
  placeholder,
  className = "",
  widthClass = "w-56",
  searchable = false,
  searchLabel,
  unitLabel,
  unitLabelPlural,
}: {
  values: string[];
  onChange: (next: string[]) => void;
  options: Array<{
    value: string;
    label: string;
    /** muted secondary text on the option row — a city beside a shop name */
    hint?: string;
  }>;
  ariaLabel: string;
  placeholder: string;
  className?: string;
  widthClass?: string;
  /** A filter box above the list, for a picker long enough to scroll. */
  searchable?: boolean;
  /** Text for that box (the caller's i18n, since this component owns none). */
  searchLabel?: string;
  /**
   * Renders the trigger as "N {unitLabel}" instead of naming the picks — for a
   * list of shops or cities the count is the useful half, and the names belong in
   * the panel. Both forms come from the caller, because this component has no
   * business guessing at a plural in another language.
   */
  unitLabel?: string;
  unitLabelPlural?: string;
}) {
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const pickRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const clearRef = useRef<HTMLButtonElement>(null);
  const [activeIndex, setActiveIndex] = useState(-1);
  const listboxId = useId();
  const selected = new Set(values);

  const needle = pick.trim().toLowerCase();
  const visible = useMemo(
    () =>
      !searchable || !needle
        ? options
        : options.filter((o) =>
            `${o.label} ${o.hint ?? ""}`.toLowerCase().includes(needle),
          ),
    [options, needle, searchable],
  );

  // A searchable picker opens with the caret already in the box — that is the
  // point of it. The filter word itself is dropped on open rather than on close,
  // so a stale one can never hide the options the next time the panel is raised.
  useEffect(() => {
    if (!open || !searchable) return;
    const raf = requestAnimationFrame(() => pickRef.current?.focus());
    return () => cancelAnimationFrame(raf);
  }, [open, searchable]);

  useEffect(() => {
    if (!open) return;
    const onDocMouseDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocMouseDown);
    return () => document.removeEventListener("mousedown", onDocMouseDown);
  }, [open]);

  const toggle = (v: string) => {
    if (selected.has(v)) onChange(values.filter((x) => x !== v));
    else onChange([...values, v]);
  };

  const moveActive = (direction: 1 | -1, focusOption = false) => {
    const optionCount = visible.length + (values.length > 0 ? 1 : 0);
    if (!optionCount) return;
    const current = activeIndex < optionCount ? activeIndex : -1;
    const next = current < 0
      ? direction > 0 ? 0 : optionCount - 1
      : (current + direction + optionCount) % optionCount;
    setActiveIndex(next);
    requestAnimationFrame(() => {
      const option = next < visible.length ? optionRefs.current[next] : clearRef.current;
      if (focusOption) option?.focus();
      option?.scrollIntoView({ block: "nearest" });
    });
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        setPick("");
        const optionsOnOpen = options.length + (values.length > 0 ? 1 : 0);
        const next = event.key === "ArrowDown" ? 0 : optionsOnOpen - 1;
        setActiveIndex(next);
        setOpen(true);
        requestAnimationFrame(() => {
          const option = next < options.length ? optionRefs.current[next] : clearRef.current;
          option?.scrollIntoView({ block: "nearest" });
        });
      } else {
        moveActive(event.key === "ArrowDown" ? 1 : -1);
      }
    } else if (event.key === "Enter" && open) {
      if (
        event.currentTarget instanceof HTMLButtonElement &&
        !event.currentTarget.hasAttribute("aria-haspopup")
      ) return;
      event.preventDefault();
      if (activeIndex >= 0 && activeIndex < visible.length) {
        toggle(visible[activeIndex].value);
      } else if (values.length > 0 && activeIndex === visible.length) {
        onChange([]);
      }
    }
  };

  const summary =
    values.length === 0
      ? placeholder
      : unitLabel
        ? `${values.length} ${
            values.length === 1 ? unitLabel : (unitLabelPlural ?? unitLabel)
          }`
        : values.length <= 2
          ? values.join(", ")
          : `${values.slice(0, 2).join(", ")} +${values.length - 2}`;

  return (
    <div ref={rootRef} className={`relative inline-block ${className}`}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-label={ariaLabel}
        onClick={() => {
          setPick("");
          setActiveIndex(-1);
          setOpen((o) => !o);
        }}
        onKeyDown={handleKeyDown}
        className={`h-10 ${widthClass} inline-flex items-center justify-between gap-2 rounded-lg border bg-white pl-3 pr-2.5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-400 ${
          values.length > 0
            ? "border-emerald-300 text-emerald-800 bg-emerald-50/50"
            : "border-slate-200 text-slate-600"
        }`}
      >
        <span className="truncate text-left">{summary}</span>
        <ChevronDown
          size={13}
          className={`flex-shrink-0 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden
        />
      </button>
      {open && (
        <ul
          id={listboxId}
          role="listbox"
          aria-multiselectable
          aria-label={ariaLabel}
          className={`absolute right-0 z-30 mt-1 max-h-64 min-w-full overflow-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg ${widthClass}`}
        >
          {searchable ? (
            // role="none" so the listbox's child contract holds: the box is
            // chrome around the options, not an option itself.
            <li role="none" className="px-2 pb-1.5 pt-1">
              <input
                ref={pickRef}
                type="text"
                value={pick}
                onChange={(e) => {
                  const nextPick = e.target.value;
                  setPick(nextPick);
                  const nextNeedle = nextPick.trim().toLowerCase();
                  const hasMatches = options.some((option) =>
                    `${option.label} ${option.hint ?? ""}`.toLowerCase().includes(nextNeedle),
                  );
                  setActiveIndex(nextNeedle && hasMatches ? 0 : -1);
                }}
                onKeyDown={handleKeyDown}
                placeholder={searchLabel ?? ariaLabel}
                aria-label={searchLabel ?? ariaLabel}
                className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50/60 px-2.5 text-[12px] font-medium text-slate-700 placeholder:font-normal placeholder:text-slate-400 focus:border-emerald-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/25"
              />
            </li>
          ) : null}
          {options.length === 0 ? (
            <li className="px-3 py-2 text-xs font-semibold text-slate-400">
              —
            </li>
          ) : visible.length === 0 ? (
            <li className="px-3 py-2 text-xs font-semibold text-slate-400">
              {`— ${pick}`}
            </li>
          ) : (
            visible.map((o, index) => {
              const on = selected.has(o.value);
              return (
                <li key={o.value} role="option" aria-selected={on}>
                  <button
                    ref={(element) => { optionRefs.current[index] = element; }}
                    type="button"
                    onKeyDown={(event) => {
                      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                        event.preventDefault();
                        moveActive(event.key === "ArrowDown" ? 1 : -1, true);
                      }
                    }}
                    onClick={() => toggle(o.value)}
                    className={`flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-semibold transition-colors ${uiOptionHighlightInteractionClass} ${
                      on ? "bg-emerald-50 text-emerald-800" : "text-slate-600"
                    }`}
                  >
                    <span
                      className={`inline-flex h-3.5 w-3.5 items-center justify-center rounded border ${
                        on
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : "border-slate-300 bg-white"
                      }`}
                    >
                      {on ? <Check size={10} /> : null}
                    </span>
                    <span className="truncate">{o.label}</span>
                    {o.hint ? (
                      <span className="ml-auto flex-shrink-0 pl-2 text-[11px] font-medium text-slate-400">
                        {o.hint}
                      </span>
                    ) : null}
                  </button>
                </li>
              );
            })
          )}
          {values.length > 0 && (
            <li className="border-t border-slate-100">
              <button
                ref={clearRef}
                type="button"
                onClick={() => onChange([])}
                className="w-full px-3 py-2 text-left text-[11px] font-bold text-slate-500 hover:bg-slate-50"
              >
                {placeholder}
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

export type { OrdersT };

/** ↑ ↓ step one place — sits beside the typed position so both quick nudges
 *  and long jumps are one gesture away. */
export function SequenceArrows({
  index,
  count,
  disabled,
  label,
  onMove,
}: {
  index: number;
  count: number;
  disabled: boolean;
  label: string;
  onMove: (dir: -1 | 1) => void;
}) {
  const btn =
    "flex h-3.5 w-5 items-center justify-center rounded text-slate-400 transition-all hover:bg-emerald-50 hover:text-emerald-600 active:scale-90 disabled:cursor-not-allowed disabled:opacity-25 disabled:hover:bg-transparent";
  return (
    <div className="flex shrink-0 flex-col -space-y-px">
      <button
        type="button"
        onClick={() => onMove(-1)}
        disabled={disabled || index === 0}
        aria-label={`↑ ${label}`}
        className={btn}
      >
        <ArrowUp size={11} />
      </button>
      <button
        type="button"
        onClick={() => onMove(1)}
        disabled={disabled || index >= count - 1}
        aria-label={`↓ ${label}`}
        className={btn}
      >
        <ArrowDown size={11} />
      </button>
    </div>
  );
}
