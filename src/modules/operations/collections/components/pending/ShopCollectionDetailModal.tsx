// src/modules/operations/collections/components/pending/ShopCollectionDetailModal.tsx
//
// The shop view for Pending Collections.
//
// Same shell, animation and size as the Trip List view: AppShellModal — the
// global view panel (fade-in overlay, scale-in panel, 96rem cap, 100vh-minus-
// header height) — with the Trip view's content entrance (`animate-fade-in-up`,
// replayed per shop) and the same scoped language switch
// (`ViewLanguageToggle`), so a click flips THIS popup to Telugu without
// touching the page behind it.
//
// The header carries the shop's identity BESIDE the title — shop name, owner
// and mobile on the title line, not stacked underneath — plus the side arrows
// that walk the shop list one by one (← / → work too).
//
// The table reads the shop's WHOLE collection history, searches it, sorts it
// from the column headers exactly like the Trip List table (ascending →
// descending → clear) and pages it with the global Pagination.
//
// Deleting lives in this view only (never on the Pending Collections table).
// Approved collections stay deletable for 14 days from approval — the same
// two-week window Shop Sales uses after insert — counted from approvedAt,
// never from the original collection date. One click starts the shared
// 10-second countdown pop; aged rows render disabled with days remaining.

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  X, IndianRupee, Calendar, User, CreditCard, Hash, FileText, Trash2, Loader2,
  Search, Wallet, Clock, Activity, Settings2, ChevronLeft, ChevronRight,
  ArrowUp, ArrowDown, Store, Pencil, Save,
} from "lucide-react";
import type { Collection, CollectionApiEntry } from "../../types/collection";
import type { Shop } from "../../../../masters/shops/types/shop";
import { collectionService } from "../../services/collectionService";
import { useSafeNotification } from "../../../../../hooks/useSafeNotification";
import { usePendingDelete } from "../../../../../hooks/usePendingDelete";
import { getDeleteWindowForStatus } from "../../utils/collectionDeleteWindow";
import { PendingDeleteNotification } from "../../../../../components/common/PendingDeleteNotification";
import { shouldShowPagination } from "../../../../../shared/ui/paginationStyles";
import { KpiCardGrid, Pagination, type KpiCardItem } from "../../../../../ui";
import AppShellModal from "../../../../../ui/AppShellModal";
import { ViewLanguageToggle } from "../../../../../ui/ViewLanguageToggle";
import { ScopedI18nProvider, useI18n } from "../../../../../i18n";
import { uiActionIconMotionClass, uiOptionHighlightInteractionClass } from "../../../../../shared/ui/uiTokens";
import { localizeTripViewText } from "../../../vehicle-trips/utils/tripViewLocalization";
import { collectionStatusKey, collectionStatusLabel } from "../../utils/collectionStatusLabel";
import { notify as globalNotify } from "../../../../../ui/notifications/notificationStore";

/** Every record for one shop in a single read; the pager handles the rest. */
const SHOP_HISTORY_LIMIT = 500;
const DEFAULT_PAGE_SIZE = 10;

/**
 * Table geometry.
 *
 * S.No is the ONE column with a width of its own — a narrow rail sized for a
 * record number, so it never takes a data column's share. The other nine
 * columns are then computed from what is left, which keeps them EXACTLY equal
 * at every width instead of hand-rounded percentages that drift a pixel apart:
 *
 *   data column = (100% − S.No rail) ÷ 9
 *
 * `table-layout: fixed` makes the browser honour these outright, so the grid
 * reads evenly however long a collection number or a collector's name gets.
 */
const DATA_COLUMN_COUNT = 9;
const SNO_COLUMN_WIDTH = "4.5rem";
const DATA_COLUMN_WIDTH = "calc((100% - " + SNO_COLUMN_WIDTH + ") / " + DATA_COLUMN_COUNT + ")";

/** One gutter for every cell — header and body alike — so text starts and ends
 *  on the same vertical lines all the way down the table. */
const CELL_PADDING_X = "px-3";

/** Columns the header can sort, mirroring the Trip List table's vocabulary. */
type ViewSortKey =
  | "collectionNo"
  | "collectionDate"
  | "amount"
  | "paymentMode"
  | "collector"
  | "status";

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
  }).format(amount);

const formatDate = (dateStr: string | null | undefined) => {
  if (!dateStr || dateStr === "-") return "—";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" });
};

function statusBadgeClass(status: string): string {
  switch (status) {
    case "Approved":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "Pending Approval":
      return "bg-orange-50 text-orange-700 border-orange-200";
    case "Rejected":
    case "Deleted":
      return "bg-rose-50 text-rose-700 border-rose-200";
    default:
      return "bg-slate-50 text-slate-700 border-slate-200";
  }
}

/** The Trip List table's sort affordance: one arrow pair, emerald when live. */
function SortArrows({ active, dir }: { active: boolean; dir: "asc" | "desc" }) {
  const base = "h-3.5 w-3.5 shrink-0 transition-colors";
  const on = "text-emerald-600";
  const off = "text-slate-300 group-hover/sort:text-slate-500";
  return (
    <span className="inline-flex shrink-0 items-center gap-0.5" aria-hidden="true">
      <ArrowUp size={13} strokeWidth={2.7} className={`${base} ${active && dir === "asc" ? on : off}`} />
      <ArrowDown size={13} strokeWidth={2.7} className={`${base} ${active && dir === "desc" ? on : off}`} />
    </span>
  );
}

interface ShopCollectionDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  shopName: string;
  allCollections: Collection[];
  shops: Shop[];
  onRefresh: () => void;
  /** Walk the (filtered, sorted) shop list one shop at a time. */
  onNavigateShop?: (direction: -1 | 1) => void;
  canGoPrev?: boolean;
  canGoNext?: boolean;
  /** 1-based position of this shop in the list, for the `3 / 200` read-out. */
  shopIndex?: number;
  shopTotal?: number;
  /** Roles without delete rights see the history without the delete affordance. */
  allowDelete?: boolean;
  fromDate?: string;
  toDate?: string;
}

function ShopCollectionDetailView({
  isOpen,
  onClose,
  shopName,
  allCollections,
  shops,
  onRefresh,
  onNavigateShop,
  canGoPrev = false,
  canGoNext = false,
  shopIndex,
  shopTotal,
  allowDelete = true,
  fromDate,
  toDate,
}: ShopCollectionDetailModalProps) {
  const { t, language, toggleLanguage } = useI18n();
  const { showNotification } = useSafeNotification();
  // Names are transliterated for display only; stored values drive every lookup.
  const shown = (value: string | null | undefined) =>
    localizeTripViewText(value ?? "", language);

  const shopCollections = useMemo(
    () =>
      allCollections
        .filter((c) => c.shopName === shopName)
        .sort((a, b) => b.collectionDate.localeCompare(a.collectionDate)),
    [allCollections, shopName],
  );

  const [recentList, setRecentList] = useState<CollectionApiEntry[]>([]);
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  const [recentLoading, setRecentLoading] = useState(false);
  const [refreshToken, setRefreshToken] = useState(0);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [sortKey, setSortKey] = useState<ViewSortKey | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [editingRecordId, setEditingRecordId] = useState<string | null>(null);
  const [editAmount, setEditAmount] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const historyCardRefs = useRef<Array<HTMLButtonElement | null>>([]);

  // Find shop info for owner/mobile
  const shopInfo = shops.find((s) => s.shopName === shopName);

  useEffect(() => {
    let cancelled = false;
    const shopId = shopInfo?.id ?? collectionService.getShopIdForName(shopName);
    if (!isOpen || !shopId) {
      if (!isOpen) setRecentList([]);
      return;
    }
    setRecentLoading(true);
    collectionService
      .fetchRecentCollectionsForShop(shopId, SHOP_HISTORY_LIMIT, { fromDate, toDate })
      .then((rows) => {
        if (!cancelled) {
          const liveRows = rows.filter((row) => !row.deleted && row.status !== "Deleted");
          setRecentList(liveRows);
          setSelectedRecordId((current) => liveRows.some((row) => String(row.id) === current) ? current : String(liveRows[0]?.id ?? "") || null);
        }
      })
      .catch(() => {
        if (!cancelled) setRecentList([]);
      })
      .finally(() => {
        if (!cancelled) setRecentLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, shopName, shopInfo?.id, refreshToken, fromDate, toDate]);

  // Every open — and every shop step — starts on page 1, unsorted, clean search.
  useEffect(() => {
    if (isOpen) {
      setPage(1);
      setSearch("");
      setSelectedRecordId(null);
      setSortKey(null);
      setSortDir("asc");
    } else {
      setPage(1);
    }
  }, [isOpen, shopName]);

  /** Arrows in the header (and ← / →) step through the shop list. */
  useEffect(() => {
    if (!isOpen || !onNavigateShop) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || target?.isContentEditable) return;
      if (event.key === "ArrowLeft" && canGoPrev) {
        event.preventDefault();
        onNavigateShop(-1);
      } else if (event.key === "ArrowRight" && canGoNext) {
        event.preventDefault();
        onNavigateShop(1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onNavigateShop, canGoPrev, canGoNext]);

  /* -------------------------------------------------------------------- *
   * Delete — the Recent Collections flow, exactly.
   *
   * One click asks for the delete; the shared 10-second pop counts down and
   * only its completion calls the service. Rows outside their window are
   * disabled up front (see `deleteHintFor` below) so the pop is never the
   * first time the operator hears about the rule.
   * ------------------------------------------------------------------ */
  const performDelete = useCallback(
    async (id: string) => {
      const row = recentList.find((entry) => String(entry.id) === String(id));
      const pending = String(row?.status ?? "").toLowerCase().startsWith("pending");
      const result = pending
        ? await collectionService.deletePendingCollection(String(id))
        : {
            success: await collectionService.deleteCollection(String(id)),
            message: undefined as string | undefined,
          };
      if (result.success) {
        showNotification(t("ops.collection.deleted_success"), "success");
        setRefreshToken((token) => token + 1);
        await onRefresh();
      } else {
        showNotification(result.message ?? t("ops.collection.delete_failed"), "error");
      }
    },
    [onRefresh, recentList, showNotification, t],
  );

  const pendingDelete = usePendingDelete<string>(performDelete);

  /** The 10-day rule, said in words, for one row. */
  const deleteHintFor = useCallback(
    (collection: CollectionApiEntry) => {
      const window = getDeleteWindowForStatus(
        collection.collectionDate,
        collection.status,
        new Date(),
        collection.approvedAt,
        collection.createdAt,
      );
      if (!window.canDelete) {
        return t("ops.collection.delete_window_closed");
      }
      if (window.daysRemaining === 0) return t("ops.collection.delete_window_last_day");
      return t("ops.collection.delete_window_open", { days: window.daysRemaining });
    },
    [t],
  );

  /**
   * The money figures count APPROVED collections only.
   *
   * `shopCollections` may contain cached history, so deleted rows are excluded
   * explicitly. Money that has not been approved yet is not collected money. The
   * two headline cards therefore answer from the approved rows alone, which is
   * also the scope of the page's own "Recent Collections" and "Last Collection"
   * columns, so the popup can never disagree with the table it was opened from.
   */
  const approvedCollections = shopCollections.filter((c) => c.status === "Approved");
  const totalCollections = approvedCollections.reduce((sum, c) => sum + (Number(c.amount) || 0), 0);
  const currentOutstanding = collectionService.getShopBalance(shopName);
  const lastCollectionDate =
    approvedCollections.length > 0 ? approvedCollections[0].collectionDate : null;

  const searchTerm = search.trim().toLowerCase();
  const filteredRecent = searchTerm
    ? recentList.filter((col) =>
        [
          col.collectionNo,
          col.collectionDate,
          col.collector,
          col.paymentMode,
          col.referenceNo,
          col.remarks,
          col.status,
          String(col.amount ?? ""),
        ].some((value) => String(value ?? "").toLowerCase().includes(searchTerm)),
      )
    : recentList;

  const focusHistoryRecord = (index: number) => {
    if (!filteredRecent.length) return;
    const next = Math.min(Math.max(index, 0), filteredRecent.length - 1);
    setSelectedRecordId(String(filteredRecent[next].id));
    window.requestAnimationFrame(() => {
      historyCardRefs.current[next]?.focus({ preventScroll: true });
      historyCardRefs.current[next]?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
  };

  const handleHistoryKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    switch (event.key) {
      case "ArrowDown": event.preventDefault(); focusHistoryRecord(index + 1); break;
      case "ArrowUp": event.preventDefault(); focusHistoryRecord(index - 1); break;
      case "Home": event.preventDefault(); focusHistoryRecord(0); break;
      case "End": event.preventDefault(); focusHistoryRecord(filteredRecent.length - 1); break;
      default: break;
    }
  };

  /**
   * Header sorting, exactly like the Trip List table: first click ascending,
   * second descending, third clears back to the newest-first register order.
   */
  const handleSortChange = useCallback(
    (key: ViewSortKey) => {
      setPage(1);
      if (sortKey !== key) {
        setSortKey(key);
        setSortDir("asc");
        return;
      }
      if (sortDir === "asc") {
        setSortDir("desc");
        return;
      }
      setSortKey(null);
      setSortDir("asc");
    },
    [sortKey, sortDir],
  );

  const sortedRecent = useMemo(() => {
    if (!sortKey) return filteredRecent;
    const direction = sortDir === "asc" ? 1 : -1;
    const value = (row: CollectionApiEntry) => {
      switch (sortKey) {
        case "amount":
          return Number(row.amount) || 0;
        default:
          return String(row[sortKey] ?? "").toLowerCase();
      }
    };
    return [...filteredRecent].sort((a, b) => {
      const left = value(a);
      const right = value(b);
      if (typeof left === "number" && typeof right === "number") {
        return (left - right) * direction;
      }
      return String(left).localeCompare(String(right)) * direction;
    });
  }, [filteredRecent, sortKey, sortDir]);

  const selectedRecord = recentList.find((row) => String(row.id) === selectedRecordId) ?? recentList[0] ?? null;
  const selectedRecordEditLocked = selectedRecord !== null && selectedRecord.canEdit === false;

  const startAmountEdit = (record: CollectionApiEntry) => {
    setEditingRecordId(String(record.id));
    setEditAmount(String(Number(record.amount) || ""));
  };

  const cancelAmountEdit = () => {
    setEditingRecordId(null);
    setEditAmount("");
  };

  const saveAmountEdit = async (record: CollectionApiEntry) => {
    const amount = Number(editAmount.replace(/,/g, ""));
    if (!Number.isFinite(amount) || amount <= 0) {
      showNotification("Enter a valid collection amount.", "error");
      return;
    }
    setSavingEdit(true);
    try {
      const saved = await collectionService.updatePendingCollectionAmount(record.id, amount);
      if (!saved) {
        showNotification("This collection is outside the 14-day edit window.", "error");
        return;
      }
      globalNotify.success(`${record.collectionNo} saved successfully.`, { placement: "top-right" });
      cancelAmountEdit();
      setRefreshToken((token) => token + 1);
      await onRefresh();
    } finally {
      setSavingEdit(false);
    }
  };

  if (!isOpen) return null;

  const startIndex = (page - 1) * pageSize;
  const pageRows = sortedRecent.slice(startIndex, startIndex + pageSize);
  const busy = recentLoading || pendingDelete.pendingItems.length > 0;

  const inr = (value: number) =>
    `₹${Number(value || 0).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  const outstanding = inr(currentOutstanding);
  const collectionsValue = inr(totalCollections);

  const kpiItems: KpiCardItem[] = [
    {
      id: "outstanding",
      label: t("ops.collection.current_outstanding"),
      value: <span className="tabular-nums">{outstanding}</span>,
      Icon: IndianRupee,
      tone: "rose",
    },
    {
      id: "collections",
      label: `${t("ops.collection.total_collections")} · ${t("ops.collection.approved_only")}`,
      value: <span className="tabular-nums">{collectionsValue}</span>,
      Icon: Wallet,
      tone: "emerald",
    },
    {
      id: "last",
      label: `${t("ops.collection.last_collection")} · ${t("ops.collection.approved_only")}`,
      value: <span className="text-base">{formatDate(lastCollectionDate)}</span>,
      Icon: Calendar,
      tone: "blue",
    },
  ];

  /**
   * One header cell: the Trip List's sortable-column pattern.
   *
   * The alignment travels with the column, so a label always sits over the
   * values it names: text columns start at the gutter, the money column and the
   * action column are centred, exactly as the Trip List lays out its numeric
   * and action columns. Right-aligning the amount (as this table used to) left
   * a wide empty half on its left and none on its right, which is what made the
   * header read as unevenly spaced.
   */
  const sortableHeader = (
    key: ViewSortKey,
    content: ReactNode,
    align: "left" | "center" | "right" = "left",
  ) => {
    const active = sortKey === key;
    return (
      <button
        type="button"
        onClick={() => handleSortChange(key)}
        aria-sort={active ? (sortDir === "asc" ? "ascending" : "descending") : "none"}
        className={`group/sort flex w-full items-center gap-1 text-[11px] font-bold uppercase tracking-wide transition-colors hover:text-emerald-700 ${
          align === "right" ? "justify-end" : align === "center" ? "justify-center" : ""
        } ${active ? "text-emerald-700" : "text-slate-500"}`}
      >
        {content}
        <SortArrows active={active} dir={sortDir} />
      </button>
    );
  };

  return (
    <AppShellModal open={isOpen} onClose={onClose} ariaLabelledBy="shop-collection-view-title" panelClassName="h-full bg-white">
      {/* Header — shop identity BESIDE the title, walk-through arrows on the
        * right; the Trip List view header shape in this page's tone. */}
      <div className="flex flex-shrink-0 flex-col gap-3 border-b border-slate-200 bg-gradient-to-r from-emerald-50/70 via-white to-emerald-50/40 px-6 py-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-100 bg-emerald-50 text-emerald-600 shadow-inner">
            <Wallet size={20} />
          </span>
          <div className="min-w-0">
            <h3 id="shop-collection-view-title" className="truncate text-base font-bold tracking-tight text-slate-800">{t("ops.collection.shop_collection_details")}</h3>
            <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs font-semibold text-slate-500"><Store size={13} className="shrink-0 text-slate-400" />{shown(shopName)}</p>
          </div>
          {shopInfo && (
            <div className="hidden">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-500 shadow-sm">
                <User size={12} className="text-slate-400" />
                {t("ops.collection.owner_label")}:
                <span className="font-bold text-slate-800">{shown(shopInfo.ownerName) || "—"}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-500 shadow-sm">
                <Hash size={12} className="text-slate-400" />
                {t("ops.collection.mobile_label")}:
                <span className="font-bold tabular-nums text-slate-800">{shopInfo.phoneNumber || "—"}</span>
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 justify-end shrink-0">
          <span className="mr-auto inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 shadow-sm lg:mr-0">
            <Clock size={12} className="text-orange-500" />
            {t("ops.collection.delete_window_rule")}
          </span>

          {onNavigateShop && (
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white p-0.5 shadow-sm">
              <button
                type="button"
                onClick={() => onNavigateShop(-1)}
                disabled={!canGoPrev}
                aria-label={t("ops.collection.previous_shop")}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-500 transition-all hover:bg-emerald-50 hover:text-emerald-600 active:scale-95 disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:bg-transparent"
              >
                <ChevronLeft size={16} />
              </button>
              {shopIndex != null && shopTotal ? (
                <span className="px-1 text-[11px] font-bold tabular-nums text-slate-500">
                  {shopIndex} / {shopTotal}
                </span>
              ) : null}
              <button
                type="button"
                onClick={() => onNavigateShop(1)}
                disabled={!canGoNext}
                aria-label={t("ops.collection.next_shop")}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-500 transition-all hover:bg-emerald-50 hover:text-emerald-600 active:scale-95 disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:bg-transparent"
              >
                <ChevronRight size={16} />
              </button>
            </span>
          )}

          <ViewLanguageToggle
            language={language}
            onToggle={toggleLanguage}
            tone="emerald"
            labelMode="target"
            ariaLabel={t("ops.trip.popup_language_toggle")}
          />
          <button
            type="button"
            onClick={onClose}
            className="group relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm transition-all hover:-translate-y-0.5 hover:border-red-100 hover:bg-red-50 hover:text-red-500 active:scale-95"
            aria-label={t("common.close")}
          >
            <span className={`inline-flex ${uiActionIconMotionClass.close}`}>
              <X size={16} />
            </span>
          </button>
        </div>
      </div>

      {/* Body — the panel scrolls, the header and footer stay put. The content
        * fades up per shop, the same entrance the Trip view's steps use. */}
      <div className="min-h-0 flex-1 overflow-hidden">
        {/* Same structure as Collection Entry → Approved → View Collection and
          * Maintenance Record: history rail left, selected record right. */}
        <div className="flex h-full min-h-0 flex-col lg:flex-row">
          <aside className="flex h-full min-h-0 w-full flex-shrink-0 flex-col overflow-hidden border-b border-slate-100 bg-slate-50/40 lg:w-96 lg:border-b-0 lg:border-r xl:w-[25rem]">
            <div className="flex items-center justify-between px-4 pt-4">
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500"><Wallet size={13} className="text-slate-400" />All collection records</p>
              <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold tabular-nums text-slate-500 ring-1 ring-slate-200">{filteredRecent.length}</span>
            </div>
            <div className="px-3 pt-2.5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t("ops.collection.search_collections_placeholder")} className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-xs font-medium outline-none transition focus:border-emerald-400 focus:ring-2 focus:ring-emerald-200" />
              </div>
            </div>
            <div className="collection-history-scroll max-h-72 min-h-0 flex-1 touch-pan-y overflow-y-scroll overscroll-contain px-3 pb-4 pt-3 [scrollbar-gutter:stable] lg:max-h-none" role="listbox" aria-label="Collection history">
              {recentLoading && recentList.length === 0 ? (
                <p className="px-2 py-8 text-center text-xs text-slate-400"><Loader2 size={15} className="mx-auto mb-2 animate-spin" />{t("common.loading")}</p>
              ) : filteredRecent.length === 0 ? (
                <p className="px-2 py-8 text-center text-xs text-slate-400">{t("ops.collection.no_collections_for_shop")}</p>
              ) : (
                <div className="space-y-1.5">
                  {filteredRecent.map((record, index) => {
                    const active = String(record.id) === String(selectedRecord?.id);
                    return (
                      <button key={record.id} ref={(node) => { historyCardRefs.current[index] = node; }} type="button" onClick={() => setSelectedRecordId(String(record.id))} onKeyDown={(event) => handleHistoryKeyDown(event, index)} role="option" aria-selected={active} tabIndex={active || (!selectedRecord && index === 0) ? 0 : -1} className={`w-full rounded-xl border px-3 py-2.5 text-left outline-none transition-all focus-visible:border-emerald-300 focus-visible:ring-2 focus-visible:ring-emerald-200 ${uiOptionHighlightInteractionClass} ${active ? "border-emerald-200 bg-white shadow-sm ring-1 ring-emerald-200" : "border-transparent hover:border-slate-200"}`}>
                        <p className="text-xs font-bold text-slate-700">{formatDate(record.collectionDate)}</p>
                        <div className="mt-1 flex items-center justify-between gap-2 text-[11px] font-medium text-slate-500"><span className="truncate">{record.collectionNo || "—"}</span><span className="shrink-0 font-bold tabular-nums text-emerald-700">{formatCurrency(Number(record.amount) || 0)}</span></div>
                        <p className="mt-0.5 truncate text-[10px] text-slate-400">{localizeTripViewText(record.paymentMode || "Cash", language)}</p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </aside>

          <div key={String(selectedRecord?.id ?? "empty")} className="min-w-0 flex-1 space-y-5 overflow-y-auto px-6 py-5 md:px-8">
            <section className="overflow-hidden rounded-xl border border-slate-200 animate-fade-in-up">
              <p className="flex items-center gap-1.5 bg-slate-50/80 px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-slate-500"><Store size={13} className="text-emerald-500" />Shop details</p>
              <div className="grid grid-cols-1 sm:grid-cols-2">
                {([[t("operations.shop_name"), shown(shopName)], [t("ops.collection.current_outstanding"), formatCurrency(currentOutstanding)], [t("ops.collection.owner_label"), shown(shopInfo?.ownerName) || "—"], [t("ops.collection.mobile_label"), shopInfo?.phoneNumber || "—"]] as [string, string][]).map(([label, value], index) => (
                  <div key={label} className={`flex items-center justify-between gap-4 bg-white px-4 py-3 ${index % 2 === 0 ? "sm:border-r" : ""} ${index < 2 ? "border-b border-slate-100" : ""}`}><span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{label}</span><span className="text-right text-[13px] font-bold text-slate-800">{value}</span></div>
                ))}
              </div>
            </section>

            {selectedRecord ? (
              <>
                <section className="animate-fade-in-up" style={{ animationDelay: "40ms" }}>
                  <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-4">
                    {(() => {
                      const rows: [string, string][] = [[t("ops.collection.collection_id"), selectedRecord.collectionNo || "—"], [t("ops.collection.collection_date"), formatDate(selectedRecord.collectionDate)], [t("table.amount"), formatCurrency(Number(selectedRecord.amount) || 0)], [t("operations.payment_mode"), localizeTripViewText(selectedRecord.paymentMode || "Cash", language)], [t("operations.reference_no"), selectedRecord.referenceNo || "—"], [t("common.remarks"), selectedRecord.remarks || "—"], [t("ops.collection.collected_by"), localizeTripViewText(selectedRecord.collector || "—", language)], [t("table.status"), collectionStatusLabel(selectedRecord.status, t)]];
                      const half = Math.ceil(rows.length / 2);
                      const column = (items: [string, string][]) => <dl className="overflow-hidden rounded-xl border border-slate-200 bg-white">{items.map(([label, value], index) => <div key={label} className={`flex items-start justify-between gap-4 px-4 py-3 transition-colors hover:bg-slate-50/60 ${index ? "border-t border-slate-100" : ""}`}><dt className="w-32 shrink-0 pt-0.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">{label}</dt><dd className={`min-w-0 flex-1 break-words text-right text-[13px] font-bold ${label === t("table.amount") ? "text-emerald-700" : "text-slate-800"}`}>{value}</dd></div>)}</dl>;
                      return <>{column(rows.slice(0, half))}{column(rows.slice(half))}</>;
                    })()}
                  </div>
                </section>
                <section className="animate-fade-in-up" style={{ animationDelay: "80ms" }}>
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-100 bg-gradient-to-r from-emerald-50/80 via-white to-emerald-50/50 px-4 py-3">
                    <span className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                      <IndianRupee size={15} />Amount received
                    </span>
                    <span className="flex flex-wrap items-center justify-end gap-2">
                      {editingRecordId === String(selectedRecord.id) ? (
                        <label className="relative block w-44">
                          <IndianRupee size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-emerald-600" />
                          <input
                            autoFocus
                            inputMode="decimal"
                            value={editAmount}
                            onChange={(event) => setEditAmount(event.target.value.replace(/[^0-9.,]/g, ""))}
                            onKeyDown={(event) => {
                              if (event.key === "Enter") void saveAmountEdit(selectedRecord);
                              if (event.key === "Escape") cancelAmountEdit();
                            }}
                            className="h-9 w-full rounded-xl border border-emerald-300 bg-white pl-8 pr-3 text-right text-sm font-bold tabular-nums text-emerald-800 outline-none transition focus:ring-4 focus:ring-emerald-100"
                            aria-label={`Amount for ${selectedRecord.collectionNo}`}
                          />
                        </label>
                      ) : (
                        <span className="text-lg font-bold tabular-nums text-emerald-700">
                          {formatCurrency(Number(selectedRecord.amount) || 0)}
                        </span>
                      )}
                      {!selectedRecord.deleted &&
                      !selectedRecordEditLocked &&
                      getDeleteWindowForStatus(
                        selectedRecord.collectionDate,
                        selectedRecord.status,
                        new Date(),
                        selectedRecord.approvedAt,
                        selectedRecord.createdAt,
                      ).canDelete ? (
                        editingRecordId === String(selectedRecord.id) ? (
                          <span className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void saveAmountEdit(selectedRecord)}
                              disabled={savingEdit}
                              className="group inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white shadow-sm transition-all hover:-translate-y-0.5 hover:bg-emerald-700 hover:shadow-md active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {savingEdit ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} className="transition-transform duration-200 group-hover:scale-110" />}
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={cancelAmountEdit}
                              disabled={savingEdit}
                              className="group inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 shadow-sm transition-all hover:-translate-y-0.5 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 active:translate-y-0 disabled:opacity-50"
                              aria-label="Cancel amount edit"
                            >
                              <X size={15} className="transition-transform duration-200 group-hover:rotate-90" />
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => startAmountEdit(selectedRecord)}
                            title="Edit collection amount"
                            className="group inline-flex h-9 items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3 text-xs font-semibold text-blue-600 shadow-sm transition-all hover:-translate-y-0.5 hover:bg-blue-50 active:translate-y-0 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-50 disabled:text-slate-300"
                          >
                            <Pencil size={14} className="transition-transform duration-200 group-hover:-rotate-12 group-hover:scale-110" />
                            Edit
                          </button>
                        )
                      ) : null}
                      {allowDelete && !selectedRecord.deleted ? (() => {
                        const deleteWindow = getDeleteWindowForStatus(
                          selectedRecord.collectionDate,
                          selectedRecord.status,
                          new Date(),
                          selectedRecord.approvedAt,
                          selectedRecord.createdAt,
                        );
                        const canDelete = selectedRecord.canDelete !== false && deleteWindow.canDelete;
                        const isCounting = pendingDelete.isPending(String(selectedRecord.id));
                        const isCommitting = pendingDelete.isCommitting(String(selectedRecord.id));
                        return (
                          <span className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                pendingDelete.requestDelete(String(selectedRecord.id), {
                                  label: `${t("ops.collection.delete_collection")} · ${
                                    selectedRecord.collectionNo || formatCurrency(Number(selectedRecord.amount) || 0)
                                  }`,
                                })
                              }
                              disabled={!canDelete || isCounting || isCommitting}
                              aria-label={`${t("ops.collection.delete_collection")} — ${deleteHintFor(selectedRecord)}`}
                              title={deleteHintFor(selectedRecord)}
                              className="group inline-flex h-9 items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3 text-xs font-semibold text-rose-600 shadow-sm transition-all hover:bg-rose-50 active:scale-95 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-50 disabled:text-slate-300 disabled:shadow-none"
                            >
                              {isCommitting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} className={uiActionIconMotionClass.delete} />}
                              {t("common.delete")}
                            </button>
                            {canDelete && deleteWindow.daysRemaining > 0 ? (
                              <span className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-slate-500">
                                {t("ops.collection.delete_days_chip", { days: deleteWindow.daysRemaining })}
                              </span>
                            ) : null}
                          </span>
                        );
                      })() : null}
                    </span>
                  </div>
                </section>
              </>
            ) : null}
          </div>
        </div>

        {/* Previous KPI/table implementation retained but not rendered. */}
        <div className="hidden">
        <div key={`${shopName}-body`} className="animate-fade-in-up space-y-4">
          {/* Shop summary — the shared KPI surface, compact so the table leads. */}
          <KpiCardGrid
            items={kpiItems}
            density="compact"
            gridClassName="lg:grid-cols-3"
            ariaLabel={t("ops.collection.shop_collection_details")}
          />

          {/* All Collections — every transaction this shop ever made. */}
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
            <div className="flex flex-col gap-3 border-b border-slate-200/80 bg-gradient-to-r from-slate-50 via-white to-emerald-50/40 px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
              <h4 className="flex items-center gap-2 text-sm font-extrabold tracking-tight text-slate-800">
                {/* The colour logo badge — same size and shape as the Rate Entry
                  * table's header mark. */}
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-100 bg-emerald-50 text-emerald-600 shadow-inner">
                  <Wallet className="h-5 w-5" />
                </span>
                {t("ops.collection.all_transactions")}
                <span className="hidden rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-700 sm:inline">
                  {filteredRecent.length} {filteredRecent.length === 1 ? t("common.entry") : t("common.entries")}
                </span>
              </h4>
              <div className="flex items-center gap-2">
                {recentLoading && recentList.length > 0 && (
                  <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                    <Loader2 size={12} className="animate-spin" />
                    {t("common.loading")}
                  </span>
                )}
                {/* Search this shop's records, so one entry is always findable. */}
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(event) => {
                      setSearch(event.target.value);
                      setPage(1);
                    }}
                    placeholder={t("ops.collection.search_collections_placeholder")}
                    className="h-9 w-56 rounded-lg border border-slate-200 bg-white pl-9 pr-8 text-sm outline-none transition-all focus:border-emerald-500 focus:ring-2 focus:ring-emerald-400/20 sm:w-64"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearch("");
                        setPage(1);
                      }}
                      aria-label={t("common.clear")}
                      className="group absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      <X size={14} className={uiActionIconMotionClass.close} />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {recentLoading && recentList.length === 0 ? (
              <div className="py-16 text-center text-sm font-medium text-slate-400">
                <span className="inline-flex items-center gap-2">
                  <Loader2 size={16} className="animate-spin text-orange-500" aria-hidden="true" />
                  {t("ops.collection.loading_view_records")}
                </span>
              </div>
            ) : recentList.length === 0 ? (
              <div className="p-8 text-center text-slate-500">{t("ops.collection.no_collections_for_shop")}</div>
            ) : filteredRecent.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">{t("empty.search_no_results")}</div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  {/* S.No keeps its narrow rail; the other nine columns are each
                    * exactly the same width (see DATA_COLUMN_WIDTH). */}
                  <table className="min-w-[104rem] w-full table-fixed divide-y divide-slate-100">
                    <colgroup>
                      <col style={{ width: SNO_COLUMN_WIDTH }} />
                      {Array.from({ length: DATA_COLUMN_COUNT }, (_, index) => (
                        <col key={index} style={{ width: DATA_COLUMN_WIDTH }} />
                      ))}
                    </colgroup>
                    <thead className="border-b border-slate-200 bg-slate-50/75">
                      <tr className="whitespace-nowrap">
                        <th className={`${CELL_PADDING_X} py-3 text-center text-[11px] font-bold uppercase tracking-wide text-slate-500`}>
                          {t("table.s_no")}
                        </th>
                        <th className={`${CELL_PADDING_X} py-3 text-center`}>
                          {sortableHeader(
                            "collectionNo",
                            <span className="inline-flex items-center gap-1.5">
                              <FileText size={13} className="shrink-0 text-emerald-500" />
                              {t("ops.collection.collection_id")}
                            </span>,
                            "center",
                          )}
                        </th>
                        <th className={`${CELL_PADDING_X} py-3 text-center`}>
                          {sortableHeader(
                            "collectionDate",
                            <span className="inline-flex items-center gap-1.5">
                              <Calendar size={13} className="shrink-0 text-blue-500" />
                              {t("ops.collection.collection_date")}
                            </span>,
                            "center",
                          )}
                        </th>
                        <th className={`${CELL_PADDING_X} py-3 text-center`}>
                          {sortableHeader(
                            "amount",
                            <span className="inline-flex items-center gap-1.5">
                              <IndianRupee size={13} className="shrink-0 text-emerald-600" />
                              {t("table.amount")}
                            </span>,
                            "center",
                          )}
                        </th>
                        <th className={`${CELL_PADDING_X} py-3 text-center`}>
                          {sortableHeader(
                            "paymentMode",
                            <span className="inline-flex items-center gap-1.5">
                              <CreditCard size={13} className="shrink-0 text-sky-500" />
                              {t("operations.payment_mode")}
                            </span>,
                            "center",
                          )}
                        </th>
                        <th className={`${CELL_PADDING_X} py-3 text-center text-[11px] font-bold uppercase tracking-wide text-slate-500`}>
                          {t("operations.reference_no")}
                        </th>
                        <th className={`${CELL_PADDING_X} py-3 text-center text-[11px] font-bold uppercase tracking-wide text-slate-500`}>
                          {t("common.remarks")}
                        </th>
                        <th className={`${CELL_PADDING_X} py-3 text-center`}>
                          {sortableHeader(
                            "collector",
                            <span className="inline-flex items-center gap-1.5">
                              <User size={13} className="shrink-0 text-violet-500" />
                              {t("ops.collection.collected_by")}
                            </span>,
                            "center",
                          )}
                        </th>
                        <th className={`${CELL_PADDING_X} py-3 text-center`}>
                          {sortableHeader(
                            "status",
                            <span className="inline-flex items-center gap-1.5">
                              <Activity size={13} className="shrink-0 text-orange-500" />
                              {t("table.status")}
                            </span>,
                            "center",
                          )}
                        </th>
                        <th className={`${CELL_PADDING_X} py-3 text-center text-[11px] font-bold uppercase tracking-wide text-slate-500`}>
                          <span className="inline-flex w-full items-center justify-center gap-1.5">
                            <Settings2 size={13} className="shrink-0 text-slate-400" />
                            {t("table.actions")}
                          </span>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {pageRows.map((col, index) => {
                        const statusKey = collectionStatusKey(col.status);
                        const translatedStatus = t(statusKey);
                        const statusLabel = translatedStatus === statusKey
                          ? collectionStatusLabel(col.status, t)
                          : translatedStatus;
                        const deleteWindow = getDeleteWindowForStatus(col.collectionDate, col.status, new Date(), col.approvedAt, col.createdAt);
                        const canDelete = allowDelete && col.canDelete !== false && deleteWindow.canDelete && !col.deleted;
                        const deleteHint = deleteHintFor(col);
                        const isCommitting = pendingDelete.isCommitting(String(col.id));
                        const isCounting = pendingDelete.isPending(String(col.id));
                        return (
                          <tr
                            key={col.id}
                            className={`transition-colors ${
                              isCounting || isCommitting ? "bg-rose-50/40" : "hover:bg-slate-50/50"
                            }`}
                          >
                            <td className={`${CELL_PADDING_X} py-3 text-center text-xs font-semibold tabular-nums text-slate-500`}>
                              {startIndex + index + 1}
                            </td>
                            <td className={`${CELL_PADDING_X} py-3 text-center text-xs font-medium tabular-nums`}>
                              <button
                                type="button"
                                onClick={() => setSelectedRecordId(String(col.id))}
                                className="max-w-full truncate rounded-md text-emerald-700 underline-offset-4 transition-colors hover:text-emerald-900 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
                                aria-label={`${t("common.view")} ${col.collectionNo || "collection"}`}
                              >
                                {col.collectionNo || "-"}
                              </button>
                            </td>
                            <td className={`${CELL_PADDING_X} py-3 text-center text-xs text-slate-600 tabular-nums whitespace-nowrap`}>
                              {formatDate(col.collectionDate)}
                            </td>
                            <td className={`${CELL_PADDING_X} py-3 text-center text-sm font-bold tabular-nums text-slate-900 whitespace-nowrap`}>
                              {formatCurrency(Number(col.amount) || 0)}
                            </td>
                            <td className={`${CELL_PADDING_X} py-3 text-center text-xs text-slate-600`}>
                              <span className="inline-flex max-w-full items-center gap-1 truncate rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                                {localizeTripViewText(col.paymentMode || "Cash", language)}
                              </span>
                            </td>
                            <td className={`${CELL_PADDING_X} py-3 text-center text-xs text-slate-600`}>
                              <span className="block truncate" title={col.referenceNo || undefined}>{col.referenceNo || "—"}</span>
                            </td>
                            <td className={`${CELL_PADDING_X} py-3 text-center text-xs text-slate-600`}>
                              <span className="block truncate" title={col.remarks || undefined}>{col.remarks || "—"}</span>
                            </td>
                            <td className={`${CELL_PADDING_X} py-3 text-center text-xs font-medium text-slate-600`}>
                              <span className="block truncate">
                                {localizeTripViewText(col.collector || "-", language)}
                              </span>
                            </td>
                            <td className={`${CELL_PADDING_X} py-3 text-center text-xs`}>
                              <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusBadgeClass(col.status)}`}>
                                {statusLabel}
                              </span>
                            </td>
                            <td className={`${CELL_PADDING_X} py-3 text-center`}>
                              {col.deleted ? (
                                // A deleted record keeps its permanent number and
                                // status, and offers nothing left to act on — the
                                // same rule the Recent Collections table follows.
                                <span className="text-xs font-semibold text-slate-300">—</span>
                              ) : (

                                <span className="inline-flex items-center justify-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      pendingDelete.requestDelete(String(col.id), {
                                        label: `${t("ops.collection.delete_collection")} · ${
                                          col.collectionNo || formatCurrency(Number(col.amount) || 0)
                                        }`,
                                      })
                                    }
                                    disabled={!canDelete || isCounting || isCommitting}
                                    aria-label={`${t("ops.collection.delete_collection")} — ${deleteHint}`}
                                    className="group inline-flex h-8 w-8 items-center justify-center rounded-xl border border-rose-100 bg-rose-50 text-rose-500 shadow-sm transition-all hover:bg-rose-500 hover:text-white active:scale-95 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-50 disabled:text-slate-300 disabled:shadow-none disabled:hover:bg-slate-50 disabled:hover:text-slate-300"
                                  >
                                    {isCommitting ? (
                                      <Loader2 size={14} className="animate-spin" />
                                    ) : (
                                      <Trash2 size={14} className={uiActionIconMotionClass.delete} />
                                    )}
                                  </button>
                                  {/* Days left in the window, visible without a
                                    * hover — the same figure the hint carries. */}
                                  {canDelete && deleteWindow.daysRemaining > 0 && (
                                    <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-slate-500">
                                      {t("ops.collection.delete_days_chip", { days: deleteWindow.daysRemaining })}
                                    </span>
                                  )}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {shouldShowPagination(sortedRecent.length) && (
                  <div className="border-t border-slate-200">
                    <Pagination
                      compact
                      page={page}
                      pageSize={pageSize}
                      totalItems={sortedRecent.length}
                      onPageChange={setPage}
                      onPageSizeChange={(size) => {
                        setPageSize(size);
                        setPage(1);
                      }}
                      disabled={busy}
                    />
                  </div>
                )}
              </>
            )}
          </div>
        </div>
        </div>
      </div>

      {/* Footer — Close only. Delete sits on the selected record, not here. */}
      <div className="flex items-center justify-end gap-3 border-t border-slate-100 bg-gradient-to-r from-slate-50/80 via-white to-slate-50/80 px-6 py-4 md:px-8 rounded-b-2xl flex-shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="group relative inline-flex items-center gap-2 px-6 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition-all active:scale-95"
          aria-label={t("common.close")}
        >
          <span className={`inline-flex ${uiActionIconMotionClass.close}`}>
            <X size={15} />
          </span>
          {t("common.close")}
        </button>
      </div>

      {/* The delayed-delete pop: 10 seconds to change your mind. */}
      <PendingDeleteNotification
        items={pendingDelete.pendingItems}
        onCancel={(id) => pendingDelete.cancel(id)}
      />
    </AppShellModal>
  );
}

/**
 * The popup owns its language: the toggle inside it flips THIS view only,
 * exactly like the Trip List view's scoped provider.
 */
export function ShopCollectionDetailModal(props: ShopCollectionDetailModalProps) {
  const { language } = useI18n();
  return (
    <ScopedI18nProvider initialLanguage={language}>
      <ShopCollectionDetailView {...props} />
    </ScopedI18nProvider>
  );
}

export default ShopCollectionDetailModal;
