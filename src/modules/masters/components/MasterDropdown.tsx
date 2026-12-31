import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search } from "lucide-react";
import { useI18n } from "../../../i18n";
import { dropdownReopenIndex } from "../../../shared/ui/dropdownReopen";

export interface MasterDropdownOption {
  value: string;
  label: string;
  /** Raw/source text retained for type-ahead once the label is translated —
   *  a Telugu name shows, but typing "anil" still finds him. Matching is always
   *  case-insensitive. Both spellings are kept (older call sites use one or the
   *  other) and both are matched. */
  searchText?: string;
  keywords?: string;
  disabled?: boolean;
  icon?: ReactNode;
}

interface MasterDropdownProps {
  label: string;
  value: string;
  options: readonly (string | MasterDropdownOption)[];
  onChange: (value: string) => void;
  /** Optional checkbox-style selection. Existing single-select call sites are
   * unchanged; multi-select consumers provide values/onValuesChange. */
  multiple?: boolean;
  values?: readonly string[];
  onValuesChange?: (values: string[]) => void;
  placeholder?: string;
  searchable?: boolean;
  /** Match search terms only at the beginning of an option. */
  searchFromStart?: boolean;
  allowClear?: boolean;
  /**
   * Let the user COMMIT the search text as the value when it matches no option
   * (press Enter, or click the "Use <text>" row). Used by rows-per-page so an
   * operator can type an arbitrary count instead of picking a preset.
   * Requires `searchable`. `validateCustom` gates what may be committed.
   */
  allowCustomValue?: boolean;
  /** Returns the value to commit, or null to reject it. */
  validateCustom?: (raw: string) => string | null;
  disabled?: boolean;
  required?: boolean;
  error?: string;
  hideLabel?: boolean;
  /**
   * Id for the trigger button so an external <label htmlFor> can name it —
   * this is what makes clicking the filter name open the dropdown. Defaults to
   * a generated id.
   */
  triggerId?: string;
  labelStyle?: "filter" | "field";
  className?: string;
  /**
   * Extra classes for the TRIGGER button itself (not the wrapper). Needed so a
   * toolbar can align the dropdown's height with the buttons beside it — the
   * trigger's own h-9 would otherwise win.
   */
  triggerClassName?: string;
  /** Action menus (Export) share the chrome, but use menu/menuitem semantics. */
  kind?: "select" | "action";
  /** Inline only for the month/year menus inside the calendar's own popup. */
  portal?: boolean;
}

const lowerOptionText = (value: unknown): string =>
  String(value ?? "").toLocaleLowerCase();

/**
 * Salary Register's Department / Employee reference, shared by every master:
 * 36px white control, 12px corners, compact type, 36px menu rows, optional
 * inset search and a subtle brand-tinted selection. Menus are portalled out
 * of scrolling forms/tables without leaving their containing modal.
 */
export default function MasterDropdown({
  label,
  value,
  options,
  onChange,
  multiple = false,
  values = [],
  onValuesChange,
  placeholder = label,
  searchable = false,
  searchFromStart = false,
  allowClear = false,
  allowCustomValue = false,
  validateCustom,
  disabled = false,
  required = false,
  error,
  hideLabel = false,
  triggerId,
  labelStyle = "filter",
  className = "",
  triggerClassName = "",
  kind = "select",
  portal = true,
}: MasterDropdownProps) {
  const { t } = useI18n();
  const autoId = useId();
  const id = triggerId ?? autoId;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  const [position, setPosition] = useState<CSSProperties>({
    visibility: "hidden",
  });
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const typeaheadRef = useRef({ text: "", time: 0 });
  const isOpen = open && !disabled;

  const items = useMemo<MasterDropdownOption[]>(() => {
    const normalized = options.map((option) => {
      if (typeof option === "string") return { value: option, label: option };
      return {
        ...option,
        value: String(option.value ?? ""),
        label: String(option.label ?? option.value ?? ""),
        searchText: option.searchText == null ? undefined : String(option.searchText),
        keywords: option.keywords == null ? undefined : String(option.keywords),
      };
    });
    return allowClear
      ? [
          { value: "", label: placeholder },
          ...normalized.filter((option) => option.value !== ""),
        ]
      : normalized;
  }, [options, allowClear, placeholder]);
  const filtered = useMemo(() => {
    const keyword = query.trim().toLocaleLowerCase();
    const matches = (value: unknown) => {
      const candidate = lowerOptionText(value);
      return searchFromStart ? candidate.startsWith(keyword) : candidate.includes(keyword);
    };
    return items.filter((option) => {
      if (allowClear && option.value === "") return true;
      if (!keyword) return true;
      return (
        matches(option.label) ||
        matches(option.searchText) ||
        matches(option.value) ||
        matches(option.keywords)
      );
    });
  }, [items, query, allowClear, searchFromStart]);
  const noMatches = !filtered.some(
    (option) => !(allowClear && option.value === ""),
  );
  const selected = items.find((option) => option.value === value);
  const selectedValues = useMemo(() => new Set(values), [values]);
  const activeId =
    active >= 0 && filtered[active] ? `${id}-option-${active}` : undefined;

  const close = (restoreFocus = false) => {
    setOpen(false);
    setQuery("");
    typeaheadRef.current = { text: "", time: 0 };
    if (restoreFocus) triggerRef.current?.focus({ preventScroll: true });
  };
  const show = (last = false) => {
    if (disabled) return;
    setPortalTarget(
      rootRef.current?.closest<HTMLElement>("[data-master-dialog]") ??
        document.body,
    );
    setQuery("");
    // Single-selects reopen at their value. Multi-selects intentionally have
    // an empty `value`, so anchor them at the most recently selected item
    // instead of incorrectly restarting at the first option.
    const selectedIndex = dropdownReopenIndex(
      items,
      value,
      multiple ? values : [],
    );
    const enabled = items.flatMap((option, index) =>
      option.disabled ? [] : [index],
    );
    setActive(
      selectedIndex >= 0
        ? selectedIndex
        : ((last ? enabled[enabled.length - 1] : enabled[0]) ?? -1),
    );
    setOpen(true);
  };
  const pick = (option: MasterDropdownOption) => {
    if (disabled || option.disabled) return;
    if (multiple) {
      if (allowClear && option.value === "") {
        onValuesChange?.([]);
        return;
      }
      const next = selectedValues.has(option.value)
        ? values.filter((entry) => entry !== option.value)
        : [...values, option.value];
      onValuesChange?.(next);
      return;
    }
    onChange(option.value);
    close(true);
  };

  /**
   * The typed text, if it is a legal custom value. `null` when custom entry is
   * off, the box is empty, the text already matches an option, or the caller's
   * validator rejects it.
   */
  const customValue = (() => {
    if (!allowCustomValue || !searchable) return null;
    const raw = query.trim();
    if (!raw) return null;
    if (
      items.some((o) => lowerOptionText(o.label) === raw.toLocaleLowerCase())
    )
      return null;
    return validateCustom ? validateCustom(raw) : raw;
  })();

  const commitCustom = () => {
    if (disabled || customValue == null) return;
    onChange(customValue);
    close(true);
  };

  useLayoutEffect(() => {
    if (!isOpen) return;
    const updatePosition = () => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const viewport = window.visualViewport;
      const viewportTop = viewport?.offsetTop ?? 0;
      const viewportLeft = viewport?.offsetLeft ?? 0;
      const viewportHeight = viewport?.height ?? window.innerHeight;
      const viewportWidth =
        viewport?.width ?? document.documentElement.clientWidth;
      const desiredHeight =
        Math.min(Math.max(filtered.length + (noMatches ? 1 : 0), 1) * 36, 180) +
        (searchable ? 46 : 0) +
        2;
      const below = viewportTop + viewportHeight - rect.bottom - 8;
      const above = rect.top - viewportTop - 8;
      const upwards = below < desiredHeight + 4 && above > below;
      const maxHeight = Math.max(
        36,
        Math.min(desiredHeight, (upwards ? above : below) - 4),
      );
      const width = Math.min(rect.width, viewportWidth - 16);
      setPosition(
        portal
          ? {
              position: "fixed",
              width,
              left: Math.max(
                viewportLeft + 8,
                Math.min(rect.left, viewportLeft + viewportWidth - width - 8),
              ),
              top: upwards ? rect.top - maxHeight - 4 : rect.bottom + 4,
              maxHeight,
            }
          : {
              position: "absolute",
              width: "100%",
              left: 0,
              ...(upwards
                ? { bottom: "calc(100% + 4px)" }
                : { top: "calc(100% + 4px)" }),
              maxHeight,
            },
      );
    };
    updatePosition();
    // Capture scrolls from nested form/table containers, not just the window.
    const onScroll = (event: Event) => {
      if (!panelRef.current?.contains(event.target as Node)) updatePosition();
    };
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", updatePosition);
    window.visualViewport?.addEventListener("resize", updatePosition);
    window.visualViewport?.addEventListener("scroll", updatePosition);
    const observer = new ResizeObserver(updatePosition);
    if (triggerRef.current) observer.observe(triggerRef.current);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", updatePosition);
      window.visualViewport?.removeEventListener("resize", updatePosition);
      window.visualViewport?.removeEventListener("scroll", updatePosition);
      observer.disconnect();
    };
  }, [isOpen, searchable, filtered.length, noMatches, portal]);

  useEffect(() => {
    if (!isOpen) return;
    if (searchable) searchRef.current?.focus({ preventScroll: true });
    const outside = (event: Event) => {
      const target = event.target as Node;
      if (
        !rootRef.current?.contains(target) &&
        !panelRef.current?.contains(target)
      ) {
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [isOpen, searchable]);

  useLayoutEffect(() => {
    if (!isOpen || !activeId) return;
    // Portalled menus may finish layout one frame after `open`. Centre the
    // selected/active option inside the list itself without moving the page.
    const frame = window.requestAnimationFrame(() => {
      const list = listRef.current;
      const option = document.getElementById(activeId);
      if (!list || !option) return;
      const nextTop = option.offsetTop - (list.clientHeight - option.offsetHeight) / 2;
      list.scrollTop = Math.max(0, nextTop);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeId, isOpen]);

  const handleKeyDown = (event: KeyboardEvent) => {
    if (disabled) return;
    const inSearch = event.target === searchRef.current;
    if (event.key === "Escape" && isOpen) {
      event.preventDefault();
      event.stopPropagation(); // Close just this menu, not its parent form/calendar.
      close(true);
    } else if (event.key === "Tab" && isOpen) {
      // The search is portalled: anchor native Tab order back at the trigger.
      if (inSearch) triggerRef.current?.focus({ preventScroll: true });
      close();
    } else if (
      ["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key) &&
      !(inSearch && ["Home", "End"].includes(event.key))
    ) {
      event.preventDefault();
      if (!isOpen) {
        show(event.key === "ArrowUp" || event.key === "End");
        return;
      }
      const enabled = filtered.flatMap((option, index) =>
        option.disabled ? [] : [index],
      );
      const current = enabled.indexOf(active);
      const next =
        event.key === "Home"
          ? enabled[0]
          : event.key === "End"
            ? enabled[enabled.length - 1]
            : event.key === "ArrowDown"
              ? enabled[(current + 1) % enabled.length]
              : enabled[(current <= 0 ? enabled.length : current) - 1];
      setActive(next ?? -1);
    } else if (event.key === "Enter" || (event.key === " " && !inSearch)) {
      event.preventDefault();
      if (!isOpen) show();
      else if (filtered[active]) pick(filtered[active]);
      // Nothing highlighted but a valid typed value: commit it.
      else if (customValue != null) commitCustom();
    } else if (
      !inSearch &&
      event.key.length === 1 &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      event.preventDefault();
      const now = event.timeStamp;
      const text =
        (now - typeaheadRef.current.time < 700
          ? typeaheadRef.current.text
          : "") + event.key.toLocaleLowerCase();
      typeaheadRef.current = { text, time: now };
      if (!isOpen) show();
      const index = items.findIndex(
        (option) =>
          !option.disabled &&
          (lowerOptionText(option.label).startsWith(text) ||
            lowerOptionText(option.value).startsWith(text)),
      );
      if (index >= 0) setActive(index);
    }
  };

  const panel = isOpen && (
    <div
      ref={panelRef}
      data-master-dropdown-panel
      onKeyDown={handleKeyDown}
      className="z-[100] flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white font-sans shadow-lg"
      style={position}
    >
      {searchable && (
        <div className="shrink-0 border-b border-slate-100 p-1.5">
          <div className="flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2">
            <Search
              size={12}
              aria-hidden="true"
              className="shrink-0 text-slate-400"
            />
            <input
              ref={searchRef}
              type="search"
              autoComplete="off"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                const keyword = event.target.value.trim().toLocaleLowerCase();
                const matchesFromQuery = (value: unknown) => {
                  const candidate = lowerOptionText(value);
                  return searchFromStart ? candidate.startsWith(keyword) : candidate.includes(keyword);
                };
                // Must mirror the `filtered` memo above exactly, searchText
                // included: a translated label (Telugu shop or person name)
                // only matches the query through its retained raw spelling, and
                // an active index computed without it would highlight — and
                // then commit on Enter — the wrong row.
                const matches = items.filter(
                  (option) =>
                    (allowClear && option.value === "") ||
                    !keyword ||
                    matchesFromQuery(option.label) ||
                    matchesFromQuery(option.searchText) ||
                    matchesFromQuery(option.value) ||
                    matchesFromQuery(option.keywords),
                );
                setActive(
                  matches.findIndex(
                    (option) =>
                      !option.disabled &&
                      (!keyword || !(allowClear && option.value === "")),
                  ),
                );
              }}
              aria-label={`${t("common.search")} ${label}`}
              aria-controls={`${id}-list`}
              aria-activedescendant={activeId}
              placeholder={t("masters.ui.search_options")}
              className="min-w-0 w-full bg-transparent text-xs font-normal text-slate-700 outline-none placeholder:text-slate-400 [&::-webkit-search-cancel-button]:appearance-none"
            />
          </div>
        </div>
      )}
      <div
        ref={listRef}
        id={`${id}-list`}
        role={kind === "action" ? "menu" : "listbox"}
        aria-label={label}
        className="relative min-h-0 overflow-y-auto overscroll-contain"
        style={{ maxHeight: 180 }}
      >
        {filtered.map((option, index) => {
          const isSelected = kind === "select" && (multiple
            ? selectedValues.has(option.value)
            : option.value === value);
          const isActive = index === active;
          return (
            <button
              key={option.value}
              id={`${id}-option-${index}`}
              type="button"
              tabIndex={-1}
              role={kind === "action" ? "menuitem" : "option"}
              aria-selected={kind === "select" ? isSelected : undefined}
              disabled={option.disabled}
              onClick={() => pick(option)}
              className={`flex h-9 w-full shrink-0 items-center gap-2 px-3 text-left text-xs font-medium disabled:cursor-not-allowed disabled:opacity-40 hover:bg-[#A7F3D0] hover:text-[#064E3B] hover:font-semibold hover:shadow-[inset_3px_0_0_#059669] ${
                isActive
                  ? "bg-[#A7F3D0] text-[#064E3B] font-semibold shadow-[inset_3px_0_0_#059669]"
                  : isSelected
                    ? "bg-white text-emerald-800"
                    : "text-slate-700 hover:bg-emerald-50 hover:text-emerald-800"
              }`}
            >
              {option.icon && (
                <span className="shrink-0" aria-hidden="true">
                  {option.icon}
                </span>
              )}
              <span className="min-w-0 flex-1 truncate" title={option.label}>
                {option.label}
              </span>
              {isSelected && (
                <Check size={14} aria-hidden="true" className="shrink-0 text-emerald-600" />
              )}
            </button>
          );
        })}
        {noMatches && customValue != null && (
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={commitCustom}
            className="flex h-9 w-full shrink-0 items-center gap-2 px-3 text-left text-xs font-semibold text-blue-600 hover:bg-blue-50"
          >
            {t("masters.ui.use_value", { value: customValue })}
          </button>
        )}
        {noMatches && customValue == null && (
          <div
            role="status"
            className="flex h-9 items-center px-3 text-xs text-slate-400"
          >
            {t("masters.ui.no_matches")}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div ref={rootRef} className={`relative min-w-0 ${className}`}>
      {!hideLabel && (
        <label
          htmlFor={id}
          className={
            labelStyle === "filter"
              ? "mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500"
              : "mb-1.5 block text-xs font-semibold text-slate-600"
          }
        >
          {label}
          {required && (
            <span className="text-red-500" aria-hidden="true">
              {" "}
              *
            </span>
          )}
        </label>
      )}
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        role={kind === "select" ? "combobox" : undefined}
        aria-label={label}
        aria-haspopup={kind === "action" ? "menu" : "listbox"}
        aria-expanded={isOpen}
        aria-controls={isOpen ? `${id}-list` : undefined}
        aria-activedescendant={isOpen && !searchable ? activeId : undefined}
        aria-required={kind === "select" ? required : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        onClick={() => (isOpen ? close() : show())}
        onKeyDown={handleKeyDown}
        className={`flex h-9 w-full items-center justify-between gap-2 rounded-xl border bg-white px-3 text-xs font-medium text-slate-700 outline-none transition focus:ring-2 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:opacity-50 ${
          error
            ? "border-red-400 focus:border-red-500 focus:ring-red-100"
            : "border-slate-200 hover:border-emerald-300 focus:border-emerald-500 focus:ring-emerald-500/20"
        } ${triggerClassName}`}
      >
        <span
          className={`truncate ${kind === "select" && !(multiple ? values.length : value) ? "text-slate-400" : "text-slate-700"}`}
        >
          {kind === "action"
            ? placeholder
            : multiple
              ? values.length === 0
                ? placeholder
                : values.length === 1
                  ? items.find((option) => option.value === values[0])?.label || values[0]
                  : `${values.length} selected`
              : selected?.label || value || placeholder}
        </span>
        <ChevronDown
          size={14}
          aria-hidden="true"
          className={`shrink-0 text-slate-400 transition-transform ${isOpen ? "rotate-180" : ""}`}
        />
      </button>
      {panel &&
        (portal && portalTarget ? createPortal(panel, portalTarget) : panel)}
      {error && (
        <p
          id={`${id}-error`}
          role="alert"
          className="mt-1 text-xs text-red-600"
        >
          {error}
        </p>
      )}
    </div>
  );
}
