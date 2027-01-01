import { useEffect, useRef, useState, type ComponentProps } from "react";
import { IndianRupee, LoaderCircle } from "lucide-react";
import useCompletedTrips from "../hooks/useCompletedTrips";
import CompletedTripsFilters from "../components/CompletedTripsFilters";
import CompletedTripsTable from "../components/CompletedTripsTable";
import EnterRateModal from "../components/EnterRateModal";
import { Pagination } from "../../../../ui/Pagination";
import { shouldShowPagination } from "../../../../shared/ui/paginationStyles";
import { useSafeNotification } from "../../../../hooks/useSafeNotification";
import { useI18n } from "../../../../i18n";
import { useShops } from "../../../masters/shops/hooks/useShops";
import { push } from "../../../../ui/notifications/notificationStore";

type EnterRateModalProps = ComponentProps<typeof EnterRateModal>;

type RateEntryFilterState = {
  fromDate: string;
  toDate: string;
  search: string;
  vehicle: string;
  supervisor: string;
};

const EMPTY_RATE_FILTER: RateEntryFilterState = {
  fromDate: "",
  toDate: "",
  search: "",
  vehicle: "",
  supervisor: "",
};

function EnterRateModalWithShopMaster(props: EnterRateModalProps) {
  const { shops, loading } = useShops();
  return <EnterRateModal {...props} shops={shops} shopsLoading={loading} />;
}

type Props = {
  embedded?: boolean;
};

export default function RatesEntryPage({ embedded = false }: Props) {
  void embedded;
  const { t } = useI18n();
  const { showNotification } = useSafeNotification();
  const tableContainerRef = useRef<HTMLDivElement>(null);
  const [selectedRowId, setSelectedRowId] = useState<number | null>(null);
  const listScrollTopRef = useRef(0);
  const returnedFromEntryRef = useRef(false);

  const {
    filteredTrips,
    paginatedTrips,
    currentPage,
    pageSize,
    totalPages,
    setCurrentPage,
    setPageSize,
    sortBy,
    sortDir,
    handleSortChange,
    filter,
    setFilter,
    resetFilters,
    vehicleList,
    supervisorList,
    modalOpen,
    selectedTrip,
    openRateEntry,
    closeRateEntry,
    saveTrip,
    saveAndLockTrip,
    loadTrips,
    loadError,
    isLoading,
    isSaving,
  } = useCompletedTrips();

  const [draftFilter, setDraftFilter] = useState<RateEntryFilterState>(EMPTY_RATE_FILTER);

  const handleOpenRateEntry = (trip: Parameters<typeof openRateEntry>[0]) => {
    listScrollTopRef.current = document.getElementById("app-scroll")?.scrollTop ?? 0;
    void openRateEntry(trip);
  };

  useEffect(() => {
    if (modalOpen) {
      returnedFromEntryRef.current = true;
      return;
    }
    if (!returnedFromEntryRef.current) return;
    returnedFromEntryRef.current = false;
    const frame = window.requestAnimationFrame(() => {
      const main = document.getElementById("app-scroll");
      if (main) main.scrollTop = listScrollTopRef.current;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [modalOpen]);

  useEffect(() => {
    const clearOutside = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;

      // The Rate Entry action lives in the filter card, outside the table
      // container. Keep the row selected through pointerdown so its click can
      // open the Rate Entry view instead of being disabled before the click fires.
      if (target.closest("[data-rate-entry-action]")) return;

      if (!tableContainerRef.current?.contains(target)) setSelectedRowId(null);
    };
    document.addEventListener("pointerdown", clearOutside);
    return () => document.removeEventListener("pointerdown", clearOutside);
  }, []);

  const hasFilters =
    filter.fromDate !== "" ||
    filter.toDate !== "" ||
    filter.search !== "" ||
    filter.vehicle !== "" ||
    filter.supervisor !== "";

  const safeCurrentPage = Math.min(currentPage, Math.max(totalPages, 1));
  const startIndex = (safeCurrentPage - 1) * pageSize;

  // Match Trip List: every filter applies as soon as it changes. The text
  // field is lightly debounced so typing never creates a request per keypress.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setFilter({ ...draftFilter, search: draftFilter.search.trim() });
      setSelectedRowId(null);
    }, draftFilter.search === filter.search ? 0 : 250);
    return () => window.clearTimeout(timer);
  }, [draftFilter, filter.search, setFilter]);

  const handleResetFilters = () => {
    setDraftFilter({ ...EMPTY_RATE_FILTER });
    resetFilters();
    setSelectedRowId(null);
    showNotification(t("ops.rate.filters_reset"), "info");
  };

  const handleRefresh = () => {
    setDraftFilter({ ...EMPTY_RATE_FILTER });
    resetFilters();
    setSelectedRowId(null);
    void loadTrips().then((ok) => {
      if (ok) showNotification(t("notification.data_refreshed"), "success");
    });
  };

  return (
    <div className={`w-full space-y-5 ${embedded ? "" : "px-3 md:px-6 py-4 bg-slate-50/50 min-h-screen text-slate-800"}`}>
      {/* Filter — separate card like trip list */}
      <div hidden={modalOpen} className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 sm:p-5">
        <CompletedTripsFilters
          fromDate={draftFilter.fromDate}
          toDate={draftFilter.toDate}
          search={draftFilter.search}
          vehicle={draftFilter.vehicle}
          supervisor={draftFilter.supervisor}
          vehicleList={vehicleList}
          supervisorList={supervisorList}
          setFromDate={(value) => setDraftFilter((current) => ({ ...current, fromDate: value }))}
          setToDate={(value) => setDraftFilter((current) => ({ ...current, toDate: value }))}
          setSearch={(value) => setDraftFilter((current) => ({ ...current, search: value }))}
          setVehicle={(value) => setDraftFilter((current) => ({ ...current, vehicle: value }))}
          setSupervisor={(value) => setDraftFilter((current) => ({ ...current, supervisor: value }))}
          onReset={handleResetFilters}
          onRefresh={handleRefresh}
          refreshing={isLoading}
          pendingTrips={filteredTrips.length}
          hasFilters={hasFilters}
        />
      </div>

      {loadError && (
        <div hidden={modalOpen} className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{loadError}</div>
      )}

      {/* Table — separate card like trip list, Rate Entry on top of table */}
      <div hidden={modalOpen} ref={tableContainerRef} className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        {/* Rate Entry table title: intentionally static; other page animations are unchanged. */}
        <div className="flex items-center px-6 py-3 border-b border-slate-100 bg-gradient-to-r from-emerald-50/60 via-white to-emerald-50/40">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 shadow-inner">
              <IndianRupee className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-800 tracking-tight">{t("ops.rate.title")}</h3>
          </div>
        </div>

        {isLoading ? (
          <div className="py-16 text-center text-sm font-medium text-slate-400">
            <span className="inline-flex items-center gap-2">
              <LoaderCircle size={16} className="animate-spin text-emerald-600" aria-hidden="true" />
              {t("ops.rate.loading_table")}
            </span>
          </div>
        ) : filteredTrips.length === 0 && !loadError ? (
          <div className="py-12 text-center text-[13px] font-medium text-slate-400">
            {t("ops.rate.no_trips")}
          </div>
        ) : (
          <>
            <CompletedTripsTable
              trips={paginatedTrips}
              onEnterRate={handleOpenRateEntry}
              onModifyRate={handleOpenRateEntry}
              onOpen={handleOpenRateEntry}
              startIndex={startIndex}
              selectedRowId={selectedRowId}
              onRowClick={(trip) => setSelectedRowId((current) => (current === trip.id ? null : trip.id))}
              onRowSelect={(trip) => setSelectedRowId(trip.id)}
              sortBy={sortBy}
              sortDir={sortDir}
              onSortChange={handleSortChange}
            />
            {shouldShowPagination(filteredTrips.length) && (
              <div className="border-t border-slate-200 bg-slate-50/50 px-3 py-2">
                <Pagination
                  page={safeCurrentPage}
                  pageSize={pageSize}
                  totalItems={filteredTrips.length}
                  onPageChange={setCurrentPage}
                  onPageSizeChange={setPageSize}
                  disabled={isLoading}
                />
              </div>
            )}
          </>
        )}
      </div>

      {modalOpen && (
        <EnterRateModalWithShopMaster
          open={modalOpen}
          inline
          trip={selectedTrip}
          onClose={closeRateEntry}
          onSave={async (deliveries) => {
            const ok = await saveTrip(deliveries);
            if (ok !== false) push(t("ops.rate.modal.saved_title"), "success", { placement: "top-right" });
            return ok;
          }}
          onSaveAndLock={async (deliveries) => {
            const ok = await saveAndLockTrip(deliveries);
            if (ok !== false) push(t("ops.rate.modal.locked_title"), "success", { placement: "top-right" });
            return ok;
          }}
          isSaving={isSaving}
          loadError={loadError}
        />
      )}

    </div>
  );
}
