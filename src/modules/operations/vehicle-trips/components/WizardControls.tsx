// src/modules/operations/vehicle-trips/components/WizardControls.tsx
//
// Shared presentation controls for the Trip Entry wizard steps:
//   • FieldLabel        — soft-coloured icon chip + label + required marker
//   • SearchDropdown    — single-select, Salary-Register-style searchable panel
//   • MultiSearchDropdown — multi-select variant with removable plain-black
//     name chips and green ✓ accents inside the panel
// Purely presentational: no data fetching, no validation, no persistence.

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { useI18n } from "../../../../i18n";
import { uiOptionHighlightClass, uiOptionHighlightInteractionClass } from "../../../../shared/ui/uiTokens";
import { parseBoxSelectionQuery } from "./boxSelectionQuery";

/** How many option rows are visible before the list scrolls. */
const VISIBLE_ITEMS = 5;
/** Fixed row height so VISIBLE_ITEMS maps to an exact pixel height. */
const ITEM_HEIGHT = 36; // h-9
const LIST_MAX_HEIGHT = VISIBLE_ITEMS * ITEM_HEIGHT;

function focusNextTabStop(current: HTMLElement | null) {
  if (!current || typeof document === "undefined") return;
  const candidates = Array.from(
    document.querySelectorAll<HTMLElement>(
      'button:not(:disabled), [role="button"][tabindex], input:not(:disabled), select:not(:disabled), textarea:not(:disabled)',
    ),
  )
    .filter((element) => element.tabIndex >= 0 && element.offsetParent !== null)
    .sort((a, b) => {
      const aIndex = a.tabIndex > 0 ? a.tabIndex : Number.MAX_SAFE_INTEGER;
      const bIndex = b.tabIndex > 0 ? b.tabIndex : Number.MAX_SAFE_INTEGER;
      return aIndex - bIndex;
    });
  const index = candidates.indexOf(current);
  candidates[index + 1]?.focus();
}

export type DropdownOption = {
  value: string;
  label: string;
  chipLabel?: string;
  /** Original-language term retained for search. */
  searchText?: string;
  /** When true, option is visible but not selectable. */
  disabled?: boolean;
  /** Optional secondary hint (e.g. locked-by trip). */
  hint?: string;
};

/** Soft-coloured icon chip ("logo") shown beside every field label. */
export const FieldLabel = React.memo(function FieldLabel({
  icon: Icon,
  tone,
  label,
  required,
}: {
  icon: React.ComponentType<{ size?: number | string; className?: string }>;
  tone: string;
  label: string;
  required?: boolean;
}) {
  return (
    <label className="text-sm font-semibold text-slate-600 flex items-center gap-2">
      <span className={`h-6 w-6 rounded-lg flex items-center justify-center shrink-0 ${tone}`}>
        <Icon size={13} />
      </span>
      <span className="truncate">{label}</span>
      {required && <span className="text-red-500">*</span>}
    </label>
  );
});

function dropdownTriggerClass(invalid: boolean, disabled: boolean): string {
  return [
    "mt-1 w-full rounded-xl border bg-white text-sm font-medium outline-none transition-all text-left",
    disabled
      ? "cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400"
      : invalid
        ? "border-red-500 focus:border-red-500 focus:ring-2 focus:ring-red-400/10"
        : "border-slate-200 hover:border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-400/10",
  ].join(" ");
}

/**
 * Read-only KPI card for the submitted/locked step views (Steps 1 & 2).
 * Tone-consistent icon chip, uppercase label and a bold truncated value.
 * Purely presentational (no coloured top accent bar).
 */
export const StepKpiCard = React.memo(function StepKpiCard({
  icon: Icon,
  tone,
  label,
  value,
  valueClass,
  cardClass,
}: {
  icon: React.ComponentType<{ size?: number | string; className?: string }>;
  /** Icon chip tone, e.g. "bg-sky-50/70 text-sky-500". */
  tone: string;
  label: string;
  value: React.ReactNode;
  valueClass?: string;
  cardClass?: string;
}) {
  return (
    <div
      className={`group relative overflow-hidden bg-white border border-slate-200/80 p-3 rounded-xl shadow-2xs transition-all duration-200 hover:shadow-sm hover:border-slate-300/80 ${cardClass ?? ""}`}
    >
      <span className="text-xs uppercase font-semibold text-slate-400 flex items-center gap-1.5 mb-1.5">
        <span className={`h-5 w-5 rounded-md flex items-center justify-center shrink-0 ${tone}`}>
          <Icon size={12} />
        </span>
        <span className="truncate">{label}</span>
      </span>
      <span className={`block text-sm font-bold text-slate-800 truncate ${valueClass ?? ""}`}>
        {value}
      </span>
    </div>
  );
});

const DropdownSearchBox = React.memo(function DropdownSearchBox({
  searchRef,
  query,
  setQuery,
  searchPlaceholder,
  onKeyDown,
}: {
  searchRef: React.RefObject<HTMLInputElement | null>;
  query: string;
  setQuery: (q: string) => void;
  searchPlaceholder: string;
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>;
}) {
  return (
    <div className="p-1.5 border-b border-slate-100 bg-slate-50/60">
      <div className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-white border border-slate-200">
        <Search size={12} className="text-slate-400 shrink-0" />
        <input
          ref={searchRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={searchPlaceholder}
          className="w-full bg-transparent text-xs text-slate-700 outline-none placeholder:text-slate-400"
        />
      </div>
    </div>
  );
});

/** Shared dropdown panel behaviour: outside-click close + autofocused search. */
function useDropdownPanel(matchMode: "includes" | "prefix" = "includes") {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const onDocClick = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  useEffect(() => {
    if (open) requestAnimationFrame(() => searchRef.current?.focus());
  }, [open]);

  const filtered = useCallback(
    (options: DropdownOption[]) => {
      const q = query.trim().toLowerCase();
      if (!q) return options;
      return options.filter((option) => {
        const haystack = (option.searchText || option.label || "").toLowerCase();
        // "prefix": only names that START with the typed letters (shop search).
        return matchMode === "prefix" ? haystack.startsWith(q) : haystack.includes(q);
      });
    },
    [query, matchMode]
  );

  const restoreTriggerFocus = useCallback(() => {
    requestAnimationFrame(() => triggerRef.current?.focus());
  }, []);

  return { open, setOpen, query, setQuery, ref, searchRef, triggerRef, restoreTriggerFocus, filtered };
}

export const SearchDropdown = React.memo(function SearchDropdown({
  value,
  options,
  placeholder,
  searchPlaceholder,
  disabled,
  invalid,
  onChange,
  matchMode = "includes",
  tabIndex = 0,
}: {
  value: string;
  options: DropdownOption[];
  placeholder: string;
  searchPlaceholder: string;
  disabled: boolean;
  invalid?: boolean;
  onChange: (value: string) => void;
  /** "prefix" → match only from the first letter (shop name search). */
  matchMode?: "includes" | "prefix";
  /** Allows a form to omit already-prefilled controls from its Tab flow. */
  tabIndex?: number;
}) {
  const { open, setOpen, query, setQuery, ref, searchRef, triggerRef, restoreTriggerFocus, filtered } = useDropdownPanel(matchMode);
  const { t } = useI18n();
  const [activeIndex, setActiveIndex] = useState(-1);
  const clearOptionRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef(new Map<string, HTMLButtonElement>());
  const visibleOptions = useMemo(
    () => filtered(options).filter((option) => !option.disabled),
    [filtered, options],
  );
  const keyboardOptions = useMemo(
    () => [{ value: "", label: placeholder }, ...visibleOptions],
    [placeholder, visibleOptions],
  );

  const selected = useMemo(
    () => options.find((option) => option.value === value) || null,
    [options, value]
  );

  const pick = useCallback(
    (next: string, moveNext = false) => {
      onChange(next);
      setOpen(false);
      setQuery("");
      if (moveNext) {
        requestAnimationFrame(() => focusNextTabStop(triggerRef.current));
      } else {
        restoreTriggerFocus();
      }
    },
    [onChange, setOpen, setQuery, restoreTriggerFocus, triggerRef]
  );

  const moveActive = (direction: 1 | -1) => {
    if (!keyboardOptions.length) return;
    const next = activeIndex < 0
      ? direction > 0 ? 0 : keyboardOptions.length - 1
      : (activeIndex + direction + keyboardOptions.length) % keyboardOptions.length;
    setActiveIndex(next);
    if (next > 0) {
      requestAnimationFrame(() =>
        optionRefs.current.get(keyboardOptions[next].value)?.scrollIntoView({ block: "nearest" }),
      );
    }
  };

  return (
    <div className="relative" ref={ref}>
      <button
        ref={triggerRef as React.RefObject<HTMLButtonElement>}
        type="button"
        tabIndex={tabIndex}
        disabled={disabled}
        onClick={() => {
          if (!open) {
            setQuery("");
            setActiveIndex(-1);
          }
          setOpen((o) => !o);
        }}
        className={`${dropdownTriggerClass(Boolean(invalid), disabled)} flex h-[42px] items-center justify-between gap-2 px-4`}
      >
        <span className={`truncate ${selected ? "text-slate-800" : "text-slate-400 font-normal"}`}>
          {selected?.label || placeholder}
        </span>
        <ChevronDown
          size={16}
          className={`shrink-0 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div className="absolute left-0 top-full z-[80] mt-1 w-full min-w-[230px] bg-white rounded-xl shadow-xl shadow-slate-200/70 border border-slate-200 overflow-hidden">
          <DropdownSearchBox
            searchRef={searchRef}
            query={query}
            setQuery={(nextQuery) => {
              setQuery(nextQuery);
              setActiveIndex(nextQuery.trim() ? 1 : -1);
            }}
            searchPlaceholder={searchPlaceholder}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                setOpen(false);
                restoreTriggerFocus();
                return;
              }
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                moveActive(event.key === "ArrowDown" ? 1 : -1);
                return;
              }
              if (event.key !== "Enter" && event.key !== "Tab") return;
              const active = activeIndex >= 0
                ? keyboardOptions[activeIndex]
                : query.trim()
                  ? visibleOptions[0]
                  : selected;
              event.preventDefault();
              if (active) {
                pick(active.value, event.key === "Tab");
              } else {
                setOpen(false);
                setQuery("");
                if (event.key === "Tab") {
                  requestAnimationFrame(() => focusNextTabStop(triggerRef.current));
                } else {
                  restoreTriggerFocus();
                }
              }
            }}
          />

          {/* Pinned "clear" row — same affordance as the Salary Register filter. */}
          <button
            type="button"
            ref={clearOptionRef}
            onClick={() => pick("")}
            className={`w-full flex items-center gap-2 px-3 h-9 text-xs font-medium text-left border-b border-slate-100 transition ${uiOptionHighlightInteractionClass} ${
              !value ? "text-emerald-500 bg-emerald-50/70" : "text-slate-600"
            }`}
          >
            <span className="w-3.5 shrink-0">{!value && <Check size={13} className="text-emerald-500" />}</span>
            <span className="truncate">{placeholder}</span>
          </button>

          <ul
            className="overflow-y-auto overscroll-contain scrollbar-thin scrollbar-thumb-slate-800 scrollbar-track-slate-200"
            style={{ maxHeight: `${LIST_MAX_HEIGHT}px` }}
          >
            {filtered(options).map((option) => {
              const isSelected = value === option.value;
              const keyboardIndex = visibleOptions.findIndex((visible) => visible.value === option.value);
              const isActive = activeIndex >= 1 && keyboardIndex + 1 === activeIndex;
              return (
                <li key={option.value}>
                  <button
                    type="button"
                    ref={(element) => {
                      if (element) optionRefs.current.set(option.value, element);
                      else optionRefs.current.delete(option.value);
                    }}
                    onClick={() => pick(option.value)}
                    className={`w-full flex items-center gap-2 px-3 h-9 text-xs font-medium text-left truncate transition ${uiOptionHighlightInteractionClass} ${
                      isActive
                        ? uiOptionHighlightClass
                        : isSelected
                        ? "text-emerald-500 bg-emerald-50/70"
                          : "text-slate-700"
                    }`}
                  >
                    <span className="w-3.5 shrink-0">
                      {isSelected && <Check size={13} className="text-emerald-500" />}
                    </span>
                    <span className="truncate">{option.label}</span>
                  </button>
                </li>
              );
            })}
            {filtered(options).length === 0 && (
              <li className="px-3 h-9 flex items-center text-xs text-slate-400">{t("masters.ui.no_matches")}</li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
});

export const MultiSearchDropdown = React.memo(function MultiSearchDropdown({
  selected: selectedValues,
  options,
  placeholder,
  searchPlaceholder,
  disabled,
  invalid,
  onChange,
  chipSummary,
  renderOptionLabel,
  selectAllLabel,
  numericRangeSelection = false,
  tabIndex = 0,
}: {
  selected: string[];
  options: DropdownOption[];
  placeholder: string;
  searchPlaceholder: string;
  disabled: boolean;
  invalid?: boolean;
  onChange: (selected: string[]) => void;
  /** When provided, the trigger shows this compact summary instead of one
   *  chip per selected value — use when the selected values are already
   *  rendered elsewhere (e.g. a dedicated box-numbers grid) so they don't
   *  appear twice. */
  chipSummary?: (count: number) => string;
  /** Optional rich label for each list row (e.g. a coloured box-number chip). */
  renderOptionLabel?: (option: DropdownOption) => React.ReactNode;
  /** When provided, a pinned "select all" row appears above the options. */
  selectAllLabel?: string;
  /** Enter accepts individual boxes and mixed comma-separated ranges, such as
   * `44,56,46` or `44, 46-56, 60 to 62`. */
  numericRangeSelection?: boolean;
  /** Allows a form to omit already-prefilled controls from its Tab flow. */
  tabIndex?: number;
}) {
  const { open, setOpen, query, setQuery, ref, searchRef, triggerRef, restoreTriggerFocus, filtered } = useDropdownPanel();
  const { t } = useI18n();
  const [activeIndex, setActiveIndex] = useState(-1);
  const optionRefs = useRef(new Map<string, HTMLButtonElement>());

  const selectedSet = useMemo(() => new Set(selectedValues), [selectedValues]);
  const visibleOptions = useMemo(
    () => filtered(options).filter((option) => !option.disabled),
    [filtered, options],
  );

  const moveActive = (direction: 1 | -1) => {
    if (!visibleOptions.length) return;
    const next = activeIndex < 0
      ? direction > 0 ? 0 : visibleOptions.length - 1
      : (activeIndex + direction + visibleOptions.length) % visibleOptions.length;
    setActiveIndex(next);
    requestAnimationFrame(() =>
      optionRefs.current.get(visibleOptions[next].value)?.scrollIntoView({ block: "nearest" }),
    );
  };

  const toggle = useCallback(
    (value: string) => {
      const option = options.find((opt) => opt.value === value);
      if (option?.disabled && !selectedSet.has(value)) return;
      const next = selectedSet.has(value)
        ? selectedValues.filter((v) => v !== value)
        : [...selectedValues, value];
      onChange(next);
    },
    [selectedSet, selectedValues, onChange, options]
  );

  return (
    <div className="relative" ref={ref}>
      <div
        ref={triggerRef as React.RefObject<HTMLDivElement>}
        role="button"
        tabIndex={disabled ? -1 : tabIndex}
        aria-disabled={disabled}
        onClick={() => {
          if (disabled) return;
          if (!open) {
            setQuery("");
            setActiveIndex(-1);
          }
          setOpen((o) => !o);
        }}
        onKeyDown={(event) => {
          if (disabled) return;
          if (event.key === "Enter" || event.key === " " || event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            if (!open) {
              setQuery("");
              setActiveIndex(-1);
              setOpen(true);
            } else if (event.key === "Enter" || event.key === " ") {
              setOpen(false);
            }
          }
        }}
        className={`${dropdownTriggerClass(Boolean(invalid), disabled)} flex min-h-[42px] flex-wrap items-center gap-1.5 px-2.5 py-1.5`}
      >
        {selectedValues.length === 0 ? (
          <span className="px-1.5 text-slate-400 font-normal">{placeholder}</span>
        ) : chipSummary ? (
          <span className="inline-flex items-center gap-1.5 px-1.5 text-xs font-semibold text-slate-800">
            <Check size={13} className="text-emerald-500 shrink-0" />
            {chipSummary(selectedValues.length)}
          </span>
        ) : (
          selectedValues.map((value) => {
            const option = options.find((opt) => opt.value === value);
            const label = option?.chipLabel ?? option?.label ?? value;
            return (
              <span
                key={value}
                className="inline-flex max-w-full items-center gap-1 text-xs font-semibold text-slate-900"
              >
                <span className="max-w-[170px] truncate">{label}</span>
                {!disabled && (
                  <button
                    type="button"
                    onClick={(event) => {
                      // Remove only this name — never toggle the dropdown.
                      event.stopPropagation();
                      onChange(selectedValues.filter((v) => v !== value));
                    }}
                    className="rounded-full p-0.5 text-slate-400 transition-colors hover:bg-red-50/70 hover:text-red-500"
                    aria-label={`Remove ${label}`}
                  >
                    <X size={11} strokeWidth={2.75} />
                  </button>
                )}
              </span>
            );
          })
        )}
        <ChevronDown
          size={16}
          className={`ml-auto shrink-0 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </div>

      {open && (
        <div className="absolute left-0 top-full z-[80] mt-1 w-full min-w-[230px] bg-white rounded-xl shadow-xl shadow-slate-200/70 border border-slate-200 overflow-hidden">
          <DropdownSearchBox
            searchRef={searchRef}
            query={query}
            setQuery={(nextQuery) => {
              setQuery(nextQuery);
              setActiveIndex(nextQuery.trim() ? 0 : -1);
            }}
            searchPlaceholder={searchPlaceholder}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                setOpen(false);
                restoreTriggerFocus();
                return;
              }
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                moveActive(event.key === "ArrowDown" ? 1 : -1);
                return;
              }
              if (event.key !== "Enter" && event.key !== "Tab") return;
              const allowed = options
                .filter((option) => !option.disabled)
                .map((option) => option.value);
              const additions = numericRangeSelection
                ? parseBoxSelectionQuery(query, allowed)
                : [];
              const fallback = activeIndex >= 0
                ? visibleOptions[activeIndex]?.value
                : query.trim()
                  ? visibleOptions[0]?.value
                  : undefined;
              const accepted = additions.length ? additions : fallback ? [fallback] : [];
              if (!accepted.length) {
                if (event.key === "Tab") {
                  setOpen(false);
                  setQuery("");
                }
                return;
              }
              event.preventDefault();
              onChange(Array.from(new Set([...selectedValues, ...accepted])));
              setQuery("");
              setOpen(false);
              if (event.key === "Tab") {
                requestAnimationFrame(() => focusNextTabStop(triggerRef.current));
              } else {
                restoreTriggerFocus();
              }
            }}
          />

          {/* Pinned "select all" row */}
          {selectAllLabel && (
            <button
              type="button"
              onClick={() =>
                onChange(
                  options.filter((opt) => !opt.disabled).map((opt) => opt.value)
                )
              }
              className={`w-full flex items-center gap-2 px-3 h-9 text-xs font-semibold text-left border-b border-slate-100 transition ${uiOptionHighlightInteractionClass} ${
                selectedValues.length === options.filter((opt) => !opt.disabled).length &&
                options.filter((opt) => !opt.disabled).length > 0
                  ? "text-blue-500 bg-blue-50/70"
                  : "text-slate-700"
              }`}
            >
              <span className="w-3.5 shrink-0">
                {selectedValues.length === options.filter((opt) => !opt.disabled).length &&
                  options.filter((opt) => !opt.disabled).length > 0 && (
                  <Check size={13} className="text-blue-500" />
                )}
              </span>
              <span className="truncate">{selectAllLabel}</span>
            </button>
          )}

          {/* Pinned "clear all" row */}
          <button
            type="button"
            onClick={() => onChange([])}
            className={`w-full flex items-center gap-2 px-3 h-9 text-xs font-medium text-left border-b border-slate-100 transition ${uiOptionHighlightInteractionClass} ${
              selectedValues.length === 0 ? "text-emerald-500 bg-emerald-50/70" : "text-slate-600"
            }`}
          >
            <span className="w-3.5 shrink-0">
              {selectedValues.length === 0 && <Check size={13} className="text-emerald-500" />}
            </span>
            <span className="truncate">{placeholder}</span>
          </button>

          <ul
            className="overflow-y-auto overscroll-contain scrollbar-thin scrollbar-thumb-slate-800 scrollbar-track-slate-200"
            style={{ maxHeight: `${LIST_MAX_HEIGHT}px` }}
          >
            {filtered(options).map((option) => {
              const isSelected = selectedSet.has(option.value);
              const isLocked = Boolean(option.disabled) && !isSelected;
              const keyboardIndex = visibleOptions.findIndex((visible) => visible.value === option.value);
              const isActive = activeIndex >= 0 && keyboardIndex === activeIndex;
              return (
                <li key={option.value}>
                  <button
                    type="button"
                    ref={(element) => {
                      if (element) optionRefs.current.set(option.value, element);
                      else optionRefs.current.delete(option.value);
                    }}
                    disabled={isLocked}
                    onClick={() => toggle(option.value)}
                    className={`w-full flex items-center gap-2 px-3 h-9 text-xs font-medium text-left truncate transition ${
                      isLocked
                        ? "text-slate-400 bg-slate-50/80 cursor-not-allowed"
                        : `${uiOptionHighlightInteractionClass} ${
                            isActive
                              ? uiOptionHighlightClass
                              : isSelected
                                ? "text-emerald-500 bg-emerald-50/70"
                                : "text-slate-700"
                          }`
                    }`}
                  >
                    <span className="w-3.5 shrink-0">
                      {isSelected && <Check size={13} className="text-emerald-500" />}
                    </span>
                    {renderOptionLabel ? (
                      renderOptionLabel(option)
                    ) : (
                      <span className="truncate flex-1">
                        {option.label}
                        {option.hint ? (
                          <span className="ml-1 font-normal text-slate-400">{option.hint}</span>
                        ) : null}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
            {filtered(options).length === 0 && (
              <li className="px-3 h-9 flex items-center text-xs text-slate-400">{t("masters.ui.no_matches")}</li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
});
