/**
 * AppShellModal — global view, perfectly centered, no blur background
 * - No blur background as requested for trip list view — global level, no blur at all
 * - Overlay covers total page including header, bg-black/20 no backdrop-blur
 * - View starts below header (panel top = header height + gap)
 * - Exactly middle from total page including navigation/sidebar
 * - Simple perfect fit, global for all pages, global view size
 * - Perfect view uses same global size (max-w 96rem, max-h calc 100vh - 64px - 2rem)
 */

import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { enterViewLayer } from "../shared/ui/viewLayer";

export type AppShellModalSize = "view" | "dialog";

type Props = {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  panelClassName?: string;
  closeOnOverlay?: boolean;
  zIndex?: number;
  inline?: boolean;
  /** Id of the heading inside the panel, so it names the dialog. */
  ariaLabelledBy?: string;
  /**
   * `view` fills the shell (trip sheets, ledgers). `dialog` is a compact
   * centred card for small forms so they do not leave an empty white panel.
   */
  size?: AppShellModalSize;
};

const PANEL_MAX_WIDTH: Record<AppShellModalSize, string> = {
  view: "min(96rem, calc(100vw - 2rem))",
  dialog: "min(42.5rem, calc(100vw - 2rem))",
};

const HEADER_H = 64;
const GAP = 16;

export default function AppShellModal({
  open,
  onClose,
  children,
  panelClassName = "",
  closeOnOverlay = true,
  zIndex = 50,
  inline = false,
  ariaLabelledBy,
  size = "view",
}: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  // Tell the shell a view is open: the header stays usable above it and the
  // toasts step aside (see shared/ui/viewLayer).
  useEffect(() => {
    if (!open || inline) return;
    return enterViewLayer();
  }, [open, inline]);

  if (!open) return null;

  if (inline) {
    return (
      <div className={panelClassName} role="region" aria-labelledby={ariaLabelledBy}>
        {children}
      </div>
    );
  }

  const content = (
    <>
      {/* Overlay — global level, no blur background as requested for trip list
          view. From `sm` up it starts BELOW the header, so the header's own
          controls (search, language, notifications) stay clickable while a view
          is open instead of dismissing it. */}
      <div
        className="fixed inset-0 animate-fade-in bg-[#103c32]/16 sm:top-16"
        style={{
          zIndex,
        }}
        onMouseDown={(e) => {
          if (!closeOnOverlay) return;
          if (e.target === e.currentTarget) onClose();
        }}
        aria-hidden="true"
      />

      {/* Panel wrapper — starts below header, total page centered including sidebar */}
      <div
        className="fixed flex items-center justify-center p-4"
        style={{
          zIndex: zIndex + 1,
          top: HEADER_H + GAP,
          left: GAP,
          right: GAP,
          bottom: GAP,
        }}
      >
        <div
          className={`relative flex flex-col overflow-hidden rounded-2xl border border-[#e4ebe5] bg-white shadow-[0_24px_70px_-28px_rgba(16,60,50,0.38)] animate-scale-in dark:border-slate-700 dark:bg-slate-900 ${size === "dialog" ? "w-full max-w-[42.5rem]" : "w-full max-w-[96rem]"} ${panelClassName}`}
          style={{
            maxWidth: PANEL_MAX_WIDTH[size],
            maxHeight: "calc(100vh - 64px - 2rem)",
            width: "100%",
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby={ariaLabelledBy}
        >
          {children}
        </div>
      </div>
    </>
  );

  if (typeof document === "undefined") return content;

  return createPortal(content, document.body);
}
