import React from "react";
import {
  X,
  ShoppingCart,
  Bird,
  Box,
  Scale,
  Store,
  Truck,
  MessageSquare,
  AlertCircle,
  Clock,
  PackageCheck,
  Tag,
  CheckCircle2,
  Save,
} from "lucide-react";
import { SearchDropdown, MultiSearchDropdown, type DropdownOption } from "../WizardControls";
import type { ShopDelivery, BoxDetail } from "../../types/trip";
import { useI18n } from "../../../../../i18n";
import { formatTripViewStamp } from "../../utils/tripViewLocalization";
import { uiActionIconMotionClass } from "../../../../../shared/ui/uiTokens";

/** Soft, eye-friendly tile palette cycled across the selected-box grid so each
 *  box number is easy to tell apart without harsh/bright colours. */
const BOX_TILE_PALETTE = [
  "bg-sky-50/70 border-sky-100 text-sky-500",
  "bg-emerald-50/70 border-emerald-100 text-emerald-500",
  "bg-violet-50/70 border-violet-100 text-violet-500",
  "bg-amber-50/70 border-amber-100 text-amber-500",
  "bg-rose-50/70 border-rose-100 text-rose-500",
  "bg-teal-50/70 border-teal-100 text-teal-500",
  "bg-indigo-50/70 border-indigo-100 text-indigo-500",
  "bg-cyan-50/70 border-cyan-100 text-cyan-500",
];

export interface Props {
  mode: "box" | "weight";
  setMode: (mode: "box" | "weight") => void;
  formData: any;
  setFormData: React.Dispatch<React.SetStateAction<any>>;
  validationErrors: any;

  farmBirds: number;
  farmWeight: number;
  boxCount: number;
  weightModeTotals: { birds: number; weight: number };
  mortKg: number;
  deliveredBirds: number;
  deliveredWeight: number;
  /** Weight mode only: farm weight − delivered weight − mortality weight. */
  weightLoss?: number;

  usedBoxIds: number[];
  safeBoxDetails: any[];
  readOnly: boolean;
  autoCaptureTime: string;

  editingId: number | null;
  editingShopId?: number | null;
  isSaving: boolean;

  onClose: () => void;
  onSubmit: (addNext?: boolean) => void;
  handleShopSelect: (selected: any) => void;
  handleBirdSelect: (selected: any) => void;
  handleBoxSelection: (ids: number[]) => void;
  handleFormChange: (field: string, value: any) => void;

  shopOptions: any[];
  birdOptions: any[];
  isFormValid: boolean;

  rows?: ShopDelivery[];
  setRows?: React.Dispatch<React.SetStateAction<ShopDelivery[]>>;
  shops?: any[];
  birdTypes?: any[];
  boxDetails?: BoxDetail[];
  tripDate?: string;
  [key: string]: any;
}

/* ─── Small presentational helpers (local only, no logic changes) ─────── */

/** Field heading with a small coloured logo chip, matching the wizard style. */
function FormLabel({ icon: Icon, tone, children, required }: {
  icon: React.ComponentType<{ size?: number | string; className?: string }>;
  tone: string;
  children: React.ReactNode;
  required?: boolean;
}) {
  return (
    <label className="text-xs font-semibold text-slate-600 flex items-center gap-2 mb-1.5">
      <span className={`h-6 w-6 rounded-lg flex items-center justify-center shrink-0 ${tone}`}>
        <Icon size={13} />
      </span>
      <span className="truncate">{children}</span>
      {required && <span className="text-rose-500">*</span>}
    </label>
  );
}

/** Uniform metric tile so every box lines up (equal height, vertically centred). */
function MetricTile({
  icon: Icon,
  tone,
  tint,
  label,
  children,
}: {
  icon: React.ComponentType<{ size?: number | string; className?: string }>;
  tone: string;
  tint: string;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`rounded-xl border p-3 min-h-[94px] flex flex-col justify-center ${tint}`}>
      <div className="flex items-center gap-1.5 mb-1.5">
        <span className={`h-6 w-6 rounded-lg flex items-center justify-center shrink-0 ${tone}`}>
          <Icon size={13} />
        </span>
        <span className="text-[11px] uppercase font-semibold text-slate-500 truncate">{label}</span>
      </div>
      {children}
    </div>
  );
}

/** Plain, neutral metric tile — no green/red accents. */
function SimpleMetric({ icon, tone, tint, label, value }: {
  icon: React.ComponentType<{ size?: number | string; className?: string }>;
  tone: string;
  tint: string;
  label: string;
  value: React.ReactNode;
}) {
  return (
    <MetricTile icon={icon} tone={tone} tint={tint} label={label}>
      <div className="text-sm font-bold text-slate-800 truncate">{value}</div>
    </MetricTile>
  );
}

export default function ShopDeliveryForm({
  mode,
  setMode,
  formData,
  validationErrors,
  farmBirds,
  farmWeight,
  mortKg,
  deliveredBirds,
  deliveredWeight,
  weightLoss = 0,
  usedBoxIds,
  safeBoxDetails,
  readOnly,
  autoCaptureTime,
  editingId,
  isSaving,
  onClose,
  onSubmit,
  handleShopSelect,
  handleBirdSelect,
  handleBoxSelection,
  handleFormChange,
  shopOptions,
  birdOptions,
  isFormValid,
}: Props) {
  const { t, language } = useI18n();
  const boxModeRef = React.useRef<HTMLButtonElement>(null);
  const weightModeRef = React.useRef<HTMLButtonElement>(null);
  const selectedBoxIds: number[] = formData.selectedBoxIds || [];
  const isEditing = editingId !== null;

  // Wizard-native (Salary-Register / Shop-Register style) dropdown options —
  // the same searchable dropdowns used by Step 1 / Step 2.
  const shopDropdownOptions: DropdownOption[] = React.useMemo(
    () => shopOptions
      .filter((o: any) => o && Number(o.value) > 0 && !o.isDisabled)
      .map((o: any) => ({ value: String(o.value), label: o.label, searchText: o.searchText || o.label })),
    [shopOptions],
  );

  const birdDropdownOptions: DropdownOption[] = React.useMemo(
    () => birdOptions
      .filter((o: any) => o && Number(o.value) > 0 && !o.isDisabled)
      .map((o: any) => ({ value: String(o.value), label: o.label, searchText: o.searchText || o.label })),
    [birdOptions],
  );

  // Same availability rule as the old BoxSelector: boxes already consumed by
  // another delivery stay hidden unless they are currently selected.
  const availableBoxDetails = React.useMemo(() => {
    const used = new Set(usedBoxIds);
    const selected = new Set(selectedBoxIds);
    return (safeBoxDetails || []).filter(
      (b: any) => !used.has(b.boxNo) || selected.has(b.boxNo),
    );
  }, [safeBoxDetails, usedBoxIds, selectedBoxIds]);
  const boxDropdownOptions: DropdownOption[] = React.useMemo(
    () => availableBoxDetails.map((b: any) => ({
      value: String(b.boxNo),
      label: `${String(b.boxNo).padStart(2, "0")} · ${b.birds} ${t("common.birds")} · ${Number(b.weight).toFixed(2)} kg`,
      chipLabel: `${String(b.boxNo).padStart(2, "0")}`,
      // Search by box number only — typing "44" must not match weight 44.xx kg.
      searchText: `${String(b.boxNo)} ${String(b.boxNo).padStart(2, "0")}`,
    })),
    [availableBoxDetails, t],
  );

  // Bright, eye-friendly coloured box-number chips for the box dropdown list.
  const boxTileClass = (boxNo: number) =>
    BOX_TILE_PALETTE[(boxNo - 1) % BOX_TILE_PALETTE.length];
  const renderBoxOptionLabel = (opt: DropdownOption) => {
    const boxNo = Number(opt.value);
    const box = availableBoxDetails.find((b: any) => String(b.boxNo) === opt.value);
    return (
      <span className="flex items-center gap-2 min-w-0">
        <span
          className={`inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-md px-1.5 text-[11px] font-bold tabular-nums ${boxTileClass(boxNo)}`}
        >
          {String(boxNo).padStart(2, "0")}
        </span>
        <span className="truncate text-xs font-medium text-slate-800">
          {box ? `${box.birds} ${t("common.birds")} · ${Number(box.weight).toFixed(2)} kg` : opt.label}
        </span>
      </span>
    );
  };

  const neutralInputClass = (invalid?: boolean) =>
    `w-full rounded-xl border px-3 text-xs font-semibold outline-none transition-all h-[40px] no-spinner ${
      invalid
        ? "border-rose-400 bg-rose-50/70 text-rose-900 focus:ring-2 focus:ring-rose-300"
        : "border-slate-200 bg-white text-slate-800 focus:border-slate-400 focus:ring-2 focus:ring-slate-200"
    }`;

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
      {/* ─── Header — title · bird type · mode toggle ─────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 px-6 py-4 border-b border-slate-100">
        <div className="flex items-center gap-3 min-w-0 mr-auto">
          <div className="h-10 w-10 rounded-xl bg-blue-500 text-white shadow-md shadow-blue-400/20 flex items-center justify-center shrink-0">
            {isEditing ? <CheckCircle2 size={20} /> : <Store size={20} />}
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-slate-800 tracking-tight truncate">
              {isEditing ? t("ops.trip.edit_shop_delivery") : t("ops.trip.add_new_shop_delivery")}
            </h3>
            {isEditing && (
              <p className="text-[11px] text-slate-400 flex items-center gap-1.5 mt-0.5">
                <Clock size={11} className="text-slate-400" />
                {t("ops.trip.auto_captured")}:
                <span className="font-semibold text-slate-600">
                  {autoCaptureTime
                    ? formatTripViewStamp(autoCaptureTime, language) || autoCaptureTime
                    : "—"}
                </span>
              </p>
            )}
          </div>
        </div>

        {/* Bird type + mode toggle + close — grouped on the right */}
        <div className="flex flex-wrap items-center justify-end gap-4 shrink-0">
        <div className="w-72 shrink-0">
          <SearchDropdown
            value={formData.birdTypeId ? String(formData.birdTypeId) : ""}
            options={birdDropdownOptions}
            placeholder={birdOptions.length > 0 ? t("ops.trip.select_bird") : t("ops.trip.no_bird_types_available")}
            searchPlaceholder={t("ops.trip.search_bird_type")}
            disabled={birdOptions.length === 0 || birdOptions[0]?.isDisabled}
            tabIndex={!isEditing && formData.birdTypeId ? -1 : 0}
            onChange={(value) => {
              if (!value) {
                handleBirdSelect(null);
                return;
              }
              const opt = birdOptions.find((o: any) => String(o.value) === value);
              handleBirdSelect(opt ? { value: opt.value, label: opt.label } : null);
            }}
          />
        </div>

        {/* Mode toggle — shows the NAME (Box Mode / Weight Mode) with its icon. */}
        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1">
            <button
              ref={boxModeRef}
              type="button"
              // Keep BOTH choices in the keyboard path. With only the active
              // choice tabbable, Add Shop -> Box Mode skipped Weight Mode and
              // jumped straight to Shop, so keyboard users could not choose
              // Weight Mode without using an arrow key.
              tabIndex={1}
              autoFocus={mode === "box"}
              onClick={() => setMode("box")}
              onKeyDown={(event) => {
                if (event.key !== "ArrowRight" && event.key !== "ArrowDown") return;
                event.preventDefault();
                setMode("weight");
                requestAnimationFrame(() => weightModeRef.current?.focus());
              }}
              aria-label={t("ops.trip.box_mode")}
              className={`flex items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-all h-[32px] px-3 whitespace-nowrap ${
                mode === "box"
                  ? "bg-blue-500 text-white shadow-sm border border-blue-500"
                  : "text-slate-500 hover:text-slate-800 border border-transparent"
              }`}
            >
              <Box size={14} />
              {t("ops.trip.box_mode")}
            </button>
            <button
              ref={weightModeRef}
              type="button"
              tabIndex={2}
              autoFocus={mode === "weight"}
              onClick={() => setMode("weight")}
              onKeyDown={(event) => {
                if (event.key !== "ArrowLeft" && event.key !== "ArrowUp") return;
                event.preventDefault();
                setMode("box");
                requestAnimationFrame(() => boxModeRef.current?.focus());
              }}
              aria-label={t("ops.trip.weight_mode")}
              className={`flex items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-all h-[32px] px-3 whitespace-nowrap ${
                mode === "weight"
                  ? "bg-purple-500 text-white shadow-sm border border-purple-500"
                  : "text-slate-500 hover:text-slate-800 border border-transparent"
              }`}
            >
              <Scale size={14} />
              {t("ops.trip.weight_mode")}
            </button>
        </div>

        <button
          type="button"
          tabIndex={-1}
          onClick={onClose}
          className="group h-9 w-9 rounded-full border border-slate-200 bg-white hover:border-red-100 hover:bg-red-50 flex items-center justify-center text-slate-400 hover:text-red-500 transition-all active:scale-95 shrink-0"
          aria-label={t("common.close")}
        >
          <X size={16} className={uiActionIconMotionClass.close} />
        </button>
        </div>
      </div>

      {/* ─── Body ────────────────────────────────────────────────────── */}
      <div className="p-6 space-y-6">
        {/* Shop name + select boxes (side by side) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <FormLabel icon={ShoppingCart} tone="bg-sky-50/70 text-sky-500" required>
              {t("operations.shop_name")}
            </FormLabel>
            <SearchDropdown
              value={formData.shopId ? String(formData.shopId) : ""}
              options={shopDropdownOptions}
              placeholder={shopOptions.length > 0 ? t("ops.trip.select_shop_ellipsis") : t("ops.trip.no_shops_available")}
              searchPlaceholder={t("ops.trip.search_shop_bird")}
              disabled={shopOptions.length === 0 || shopOptions[0]?.isDisabled}
              tabIndex={3}
              matchMode="prefix"
              onChange={(value) => {
                if (!value) {
                  handleShopSelect(null);
                  return;
                }
                const opt = shopOptions.find((o: any) => String(o.value) === value);
                handleShopSelect(opt ? { value: opt.value, label: opt.label } : null);
              }}
            />
          </div>

          <div>
            <FormLabel icon={PackageCheck} tone="bg-emerald-50/70 text-emerald-500">
              {t("ops.trip.select_available_boxes")}
            </FormLabel>
            {safeBoxDetails.length > 0 ? (
              <MultiSearchDropdown
                selected={formData.selectedBoxIds.map(String)}
                options={boxDropdownOptions}
                placeholder={t("ops.trip.select_boxes_from_pickup")}
                searchPlaceholder={t("ops.trip.search_box_number")}
                disabled={readOnly}
                tabIndex={4}
                chipSummary={(count) => t("ops.trip.boxes_selected", { count })}
                renderOptionLabel={renderBoxOptionLabel}
                selectAllLabel={t("ops.trip.select_all_boxes")}
                numericRangeSelection
                onChange={(values) => handleBoxSelection(values.map(Number))}
              />
            ) : (
              <div className="border border-slate-200 rounded-xl p-2 bg-slate-50 text-center flex items-center justify-center gap-1.5 h-[42px]">
                <AlertCircle size={14} className="text-slate-400" />
                <p className="text-xs text-slate-500">{t("ops.trip.no_boxes_from_pickup")}</p>
              </div>
            )}
          </div>
        </div>

        {/* Box numbers list (full width, neat at any count) */}
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="h-6 w-6 rounded-lg bg-indigo-50/70 text-indigo-500 flex items-center justify-center shrink-0">
              <Tag size={13} />
            </span>
            <span className="text-xs font-semibold text-slate-600">{t("ops.trip.box_nos_list")}</span>
            <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-indigo-50/70 px-1.5 text-xs font-bold text-indigo-500 tabular-nums">
              {selectedBoxIds.length}
            </span>
            {selectedBoxIds.length > 0 && !readOnly && (
              <button
                type="button"
                tabIndex={-1}
                onClick={() => handleBoxSelection([])}
                className="ml-auto inline-flex h-6 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-500 transition-colors hover:border-rose-100 hover:bg-rose-50/70 hover:text-rose-500"
              >
                <X size={11} />
                {t("common.clear")}
              </button>
            )}
          </div>
          {selectedBoxIds.length > 0 ? (
            <div
              className={`grid gap-1.5 rounded-xl border border-slate-200 bg-slate-50/60 p-2 ${
                selectedBoxIds.length > 12
                  ? "grid-cols-[repeat(auto-fill,minmax(42px,1fr))]"
                  : "grid-cols-[repeat(auto-fill,minmax(52px,1fr))]"
              }`}
            >
              {selectedBoxIds.map((id, idx) => (
                <span
                  key={id}
                  className={`flex items-center justify-center gap-1 rounded-lg border px-1 font-bold shadow-xs ${
                    selectedBoxIds.length > 12 ? "h-8 text-xs" : "h-9 text-xs"
                  } ${BOX_TILE_PALETTE[idx % BOX_TILE_PALETTE.length]}`}
                >
                  <span className="tabular-nums">{String(id).padStart(2, "0")}</span>
                  {!readOnly && (
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={() => handleBoxSelection(selectedBoxIds.filter((x) => x !== id))}
                      className="rounded p-0.5 opacity-60 transition-colors hover:opacity-100 hover:bg-black/5"
                      aria-label={`${t("common.remove")} ${String(id).padStart(2, "0")}`}
                    >
                      <X size={10} strokeWidth={2.75} />
                    </button>
                  )}
                </span>
              ))}
            </div>
          ) : (
            <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-3 text-xs text-slate-400 italic">
              {t("ops.trip.none_selected")}
            </div>
          )}
        </div>

        {/* Keep the balance warning below the box list so it never changes the
            height of one KPI tile or pushes the other KPI columns out of line. */}
        {mode === "weight" && validationErrors.birdsMismatch && !validationErrors.birdsExceedFarm && (
          <div className="flex min-h-9 items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs font-semibold leading-5 text-amber-700" role="alert">
            <AlertCircle size={14} className="mt-0.5 shrink-0" />
            <span>{t("ops.trip.validate.birds_mismatch", {
              pickup: farmBirds,
              delivered: Number(formData.birds) || 0,
              mortality: Number(formData.mortality) || 0,
              total: (Number(formData.birds) || 0) + (Number(formData.mortality) || 0),
            })}</span>
          </div>
        )}

        {/* Mode-specific breakdown */}
        {mode === "box" ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* Farm — birds above weight */}
            <div className="space-y-3">
              <SimpleMetric
                icon={Bird}
                tone="bg-sky-50/70 text-sky-500"
                tint="bg-sky-50/50 border-sky-100"
                label={t("ops.trip.farm_birds")}
                value={farmBirds}
              />
              <SimpleMetric
                icon={Scale}
                tone="bg-blue-50/70 text-blue-500"
                tint="bg-blue-50/50 border-blue-100"
                label={t("ops.trip.farm_weight_kg")}
                value={farmWeight.toFixed(2)}
              />
            </div>

            {/* Delivered — birds above weight */}
            <div className="space-y-3">
              <SimpleMetric
                icon={Truck}
                tone="bg-emerald-50/70 text-emerald-500"
                tint="bg-emerald-50/50 border-emerald-100"
                label={t("ops.trip.delivered_birds")}
                value={deliveredBirds}
              />
              <SimpleMetric
                icon={Scale}
                tone="bg-teal-50/70 text-teal-500"
                tint="bg-teal-50/50 border-teal-100"
                label={t("ops.trip.delivered_weight_kg")}
                value={deliveredWeight > 0 ? deliveredWeight.toFixed(2) : "0.00"}
              />
            </div>

            {/* Mortality — birds (input) + weight auto from avg farm wt */}
            <div className="space-y-3">
              <MetricTile
                icon={AlertCircle}
                tone="bg-rose-50/70 text-rose-500"
                tint="bg-rose-50/50 border-rose-100"
                label={t("ops.trip.mortality_birds")}
              >
                <input
                  type="number"
                  value={formData.mortality || ""}
                  onChange={(e) => handleFormChange("mortality", Number(e.target.value))}
                  placeholder="0"
                  min="0"
                  tabIndex={5}
                  className={neutralInputClass(validationErrors.birdsExceed)}
                />
                {validationErrors.birdsExceed && (
                  <p className="text-[10px] text-rose-500 mt-1 flex items-center gap-1 font-medium">
                    <AlertCircle size={10} /> {t("ops.trip.max")}: {farmBirds}
                  </p>
                )}
              </MetricTile>
              <SimpleMetric
                icon={Scale}
                tone="bg-amber-50/70 text-amber-500"
                tint="bg-amber-50/50 border-amber-100"
                label={t("ops.trip.mortality_weight_kg")}
                value={mortKg > 0 ? mortKg.toFixed(2) : "0.00"}
              />
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* Farm — cumulative birds above weight */}
            <div className="space-y-3">
              <SimpleMetric
                icon={Bird}
                tone="bg-sky-50/70 text-sky-500"
                tint="bg-sky-50/50 border-sky-100"
                label={t("ops.trip.farm_birds")}
                value={farmBirds}
              />
              <SimpleMetric
                icon={Scale}
                tone="bg-blue-50/70 text-blue-500"
                tint="bg-blue-50/50 border-blue-100"
                label={t("ops.trip.farm_weight_kg")}
                value={farmWeight.toFixed(2)}
              />
            </div>

              {/* Delivered — birds above weight (editable) */}
              <div className="space-y-3">
                <MetricTile
                  icon={Truck}
                  tone="bg-emerald-50/70 text-emerald-500"
                  tint="bg-emerald-50/50 border-emerald-100"
                  label={t("ops.trip.delivered_birds")}
                >
                  <input
                    type="number"
                    value={formData.birds || ""}
                    onChange={(e) => handleFormChange("birds", Number(e.target.value))}
                    placeholder="0"
                    min="0"
                    tabIndex={6}
                    className={neutralInputClass(validationErrors.birdsExceedFarm)}
                  />
                  {validationErrors.birdsExceedFarm && (
                    <p className="text-[10px] text-rose-500 mt-1 flex items-center gap-1 font-medium">
                      <AlertCircle size={10} /> {t("ops.trip.max")}: {farmBirds}
                    </p>
                  )}
                </MetricTile>
                <MetricTile
                  icon={Scale}
                  tone="bg-teal-50/70 text-teal-500"
                  tint="bg-teal-50/50 border-teal-100"
                  label={t("ops.trip.delivered_weight_kg")}
                >
                  <input
                    type="number"
                    step="0.01"
                    value={formData.weight || ""}
                    onChange={(e) => handleFormChange("weight", Number(e.target.value))}
                    placeholder="0.00"
                    min="0"
                    tabIndex={7}
                    className={neutralInputClass(validationErrors.weightExceedFarm)}
                  />
                  {validationErrors.weightExceedFarm && (
                    <p className="text-[10px] text-rose-500 mt-1 flex items-center gap-1 font-medium">
                      <AlertCircle size={10} /> {t("ops.trip.max")}: {farmWeight.toFixed(2)} kg
                    </p>
                  )}
                </MetricTile>
              </div>

              {/* Mortality — birds + optional weight (not mandatory) */}
              <div className="space-y-3">
                <MetricTile
                  icon={AlertCircle}
                  tone="bg-rose-50/70 text-rose-500"
                  tint="bg-rose-50/50 border-rose-100"
                  label={t("ops.trip.mortality_birds")}
                >
                  <input
                    type="number"
                    value={formData.mortality || ""}
                    onChange={(e) => handleFormChange("mortality", Number(e.target.value))}
                    placeholder="0"
                    min="0"
                  tabIndex={5}
                    className={neutralInputClass()}
                  />
                </MetricTile>
                <MetricTile
                  icon={Scale}
                  tone="bg-amber-50/70 text-amber-500"
                  tint="bg-amber-50/50 border-amber-100"
                  label={t("ops.trip.mortality_weight_kg")}
                >
                  <input
                    type="number"
                    step="0.01"
                    value={formData.mortWeight || ""}
                    onChange={(e) => {
                      const raw = e.target.value;
                      handleFormChange("mortWeight", raw === "" ? 0 : Number(raw));
                    }}
                    placeholder={t("ops.trip.optional")}
                    min="0"
                    tabIndex={-1}
                    className={neutralInputClass()}
                  />
                </MetricTile>
              </div>
            </div>
        )}

        {/* Weight loss, optional sub-shop and remarks stay on one row. */}
        <div
          className={`grid gap-5 ${
            mode === "weight"
              ? "grid-cols-1 lg:grid-cols-[minmax(13rem,1fr)_minmax(0,1fr)_minmax(0,1.2fr)]"
              : "grid-cols-1 sm:grid-cols-2"
          }`}
        >
          {mode === "weight" && (
            <div>
              <FormLabel icon={Scale} tone="bg-amber-50/70 text-amber-500">
                {t("ops.trip.kpi_weight_loss")}
              </FormLabel>
              <div className="h-[40px] rounded-xl border border-amber-100 bg-amber-50/40 px-3.5 flex items-center justify-between gap-3">
                <span className="text-[11px] text-slate-500 font-medium truncate">
                  {t("ops.trip.farm_weight_kg")} − {t("ops.trip.delivered_weight_kg")}
                </span>
                <span className="text-sm font-bold text-amber-600 tabular-nums shrink-0">
                  {weightLoss > 0 ? weightLoss.toFixed(2) : "0.00"} {t("common.kg")}
                </span>
              </div>
            </div>
          )}
          <div>
            <FormLabel icon={Store} tone="bg-blue-50/70 text-blue-500">
              Sub Shop Name
            </FormLabel>
            <input
              value={formData.subShopName || ""}
              onChange={(e) => handleFormChange("subShopName", e.target.value)}
              placeholder="Optional sub shop name"
              maxLength={200}
              tabIndex={8}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-200 h-[40px] transition-all placeholder:text-slate-400"
            />
          </div>
          <div>
            <FormLabel icon={MessageSquare} tone="bg-violet-50/70 text-violet-500">
              {t("common.remarks")}
            </FormLabel>
            <input
              value={formData.remarks || ""}
              onChange={(e) => handleFormChange("remarks", e.target.value)}
              placeholder={t("ops.trip.optional_delivery_notes")}
              tabIndex={-1}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-200 h-[40px] transition-all placeholder:text-slate-400"
            />
          </div>
        </div>
      </div>

      {/* ─── Footer actions ──────────────────────────────────────────── */}
      <div className="flex flex-col gap-3 px-6 py-4 border-t border-slate-100 bg-slate-50/60 sm:flex-row sm:items-center sm:justify-between">
        <span className="text-[11px] text-slate-400 hidden sm:block">
          {isFormValid
            ? t("ops.trip.ready_to_save")
            : t("ops.trip.complete_required_fields")}
        </span>
        <div className="flex w-full flex-col gap-2 sm:ml-auto sm:w-auto sm:flex-row sm:items-center">
          <button
            type="button"
            tabIndex={-1}
            onClick={onClose}
            className="w-full px-5 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-800 text-xs font-semibold transition-all active:scale-95 sm:w-auto"
          >
            {t("common.cancel")}
          </button>
          {!isEditing && (
            <button
              type="button"
              tabIndex={9}
              onClick={() => onSubmit(true)}
              disabled={isSaving || !isFormValid}
              className={`inline-flex w-full items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all active:scale-95 sm:w-auto ${
                isFormValid && !isSaving
                  ? "bg-emerald-500 hover:bg-emerald-600 text-white shadow-sm"
                  : "bg-slate-200 text-slate-400 cursor-not-allowed"
              }`}
            >
              <Save size={15} />
              {t("ops.trip.save_delivery_add_next_shop")}
            </button>
          )}
          <button
            type="button"
            tabIndex={9}
            onClick={() => onSubmit()}
            disabled={isSaving || !isFormValid}
            className={`inline-flex w-full items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition-all active:scale-95 sm:w-auto ${
              isFormValid && !isSaving
                ? "bg-emerald-500 hover:bg-emerald-600 text-white shadow-sm"
                : "bg-slate-200 text-slate-400 cursor-not-allowed"
            }`}
          >
            <Save size={15} className="transition-transform duration-200 group-hover:-translate-y-0.5" />
            {isEditing ? t("ops.trip.update_delivery") : t("ops.trip.save_delivery")}
          </button>
        </div>
      </div>
    </div>
  );
}
