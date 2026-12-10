"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";

/**
 * Opening card: holds the page on the Duskline mark while the sky HDRI loads and
 * the aircraft's first frame renders, then lifts like a cabin shade. It never blocks for
 * longer than a few seconds, and the page underneath is fully server-rendered.
 */
export function Preloader() {
  const [sceneReady, setSceneReady] = useState(false);
  const [minDone, setMinDone] = useState(false);
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    const onReady = () => setSceneReady(true);
    window.addEventListener("duskline:ready", onReady);
    const a = window.setTimeout(() => setMinDone(true), 1100);
    const b = window.setTimeout(() => setTimedOut(true), 6500);
    return () => {
      window.removeEventListener("duskline:ready", onReady);
      window.clearTimeout(a);
      window.clearTimeout(b);
    };
  }, []);

  const done = timedOut || (minDone && sceneReady);

  return (
    <AnimatePresence>
      {!done && (
        <motion.div
          key="preloader"
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[radial-gradient(ellipse_at_50%_120%,#3b2a4a,#10172b_55%,#0b1020)]"
          exit={{ clipPath: "inset(0% 0% 100% 0%)" }}
          initial={{ clipPath: "inset(0% 0% 0% 0%)" }}
          transition={{ duration: 1.1, ease: [0.76, 0, 0.24, 1] }}
          aria-hidden
        >
          <motion.div
            initial={{ opacity: 0, y: 12, filter: "blur(8px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col items-center"
          >
            <span className="text-champagne">✦</span>
            <span className="mt-3 font-serif text-[44px] leading-none tracking-[-0.01em] text-ivory">Duskline</span>
            <span className="mt-4 font-mono text-[9.5px] uppercase tracking-[0.42em] text-ivory/45">Preparing your evening</span>
          </motion.div>
          <div className="mt-10 h-px w-[180px] overflow-hidden bg-ivory/10">
            <motion.div
              className="h-full origin-left bg-gradient-to-r from-champagne to-ember"
              initial={{ scaleX: 0 }}
              animate={{ scaleX: sceneReady ? 1 : 0.86 }}
              transition={{ duration: sceneReady ? 0.5 : 4.5, ease: sceneReady ? "easeOut" : [0.1, 0.7, 0.3, 1] }}
            />
          </div>
          <span className="mt-3 font-mono text-[9.5px] tracking-[0.3em] text-ivory/35">BOM — LHR · 18:40</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
