"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

type Props = {
  trigger: (props: { open: boolean; toggle: () => void }) => ReactNode;
  children: (close: () => void) => ReactNode;
  width?: number;
  className?: string;
  label: string;
};

/**
 * Anchored popover rendered in a portal so it is never clipped by the pinned,
 * overflow-hidden stages. Flips above the trigger when there's no room below.
 */
export function Popover({ trigger, children, width = 300, className = "", label }: Props) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number; above: boolean }>({ left: 0, top: 0, above: false });

  const close = useCallback(() => setOpen(false), []);
  const toggle = useCallback(() => setOpen((o) => !o), []);

  const place = useCallback(() => {
    const a = anchor.current?.getBoundingClientRect();
    if (!a) return;
    const h = panel.current?.offsetHeight ?? 320;
    const vw = window.innerWidth;
    const w = Math.min(width, vw - 24);
    const left = Math.min(Math.max(12, a.left), vw - w - 12);
    const below = a.bottom + 10 + h < window.innerHeight;
    setPos({ left, top: below ? a.bottom + 10 : a.top - 10 - h, above: !below });
  }, [width]);

  useLayoutEffect(() => {
    if (open) place();
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (anchor.current?.contains(t) || panel.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onScroll = () => setOpen(false);
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", place);
    };
  }, [open, place]);

  return (
    <div ref={anchor} className={className}>
      {trigger({ open, toggle })}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                ref={panel}
                role="dialog"
                aria-label={label}
                initial={{ opacity: 0, y: pos.above ? 8 : -8, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: pos.above ? 6 : -6, scale: 0.98 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                onAnimationStart={place}
                style={{ position: "fixed", left: pos.left, top: pos.top, width: Math.min(width, typeof window !== "undefined" ? window.innerWidth - 24 : width), zIndex: 80 }}
                className="glass rounded-2xl p-4 text-ivory"
              >
                {children(close)}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
