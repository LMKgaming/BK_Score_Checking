import React, { useEffect, useRef, useState } from "react";
import { animate, motion } from "motion/react";

export const SPRING_PILL = { type: "spring", stiffness: 420, damping: 32, mass: 0.8 };
export const EASE_OUT = [0.22, 1, 0.36, 1];

export function hasReducedMotion() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return true;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function formatNumber(val, decimals) {
  const n = Number(val);
  return Number.isFinite(n) ? n.toFixed(decimals) : (0).toFixed(decimals);
}

export function NumberTicker({ value, decimals = 4, className = "" }) {
  const target = Number.isFinite(Number(value)) ? Number(value) : 0;
  const [display, setDisplay] = useState(() => formatNumber(target, decimals));
  const prevRef = useRef(target);

  useEffect(() => {
    const prev = prevRef.current;
    if (Math.abs(target - prev) < 1e-9 || hasReducedMotion()) {
      prevRef.current = target;
      setDisplay(formatNumber(target, decimals));
      return undefined;
    }
    const controls = animate(prev, target, {
      duration: 0.45,
      ease: EASE_OUT,
      onUpdate: (latest) => setDisplay(latest.toFixed(decimals)),
      onComplete: () => {
        prevRef.current = target;
        setDisplay(formatNumber(target, decimals));
      },
    });
    return () => {
      prevRef.current = target;
      controls.stop();
    };
  }, [target, decimals]);

  return <span className={className}>{display}</span>;
}

export function AnimatedPanel({ active, id, labelledBy, children }) {
  return (
    <div
      role="tabpanel"
      id={id}
      aria-labelledby={labelledBy}
      className="tab-panel"
      hidden={!active}
    >
      <motion.div
        initial={false}
        animate={active ? { opacity: 1, y: 0 } : { opacity: 0, y: 8 }}
        transition={{ duration: 0.24, ease: EASE_OUT }}
        className="tab-panel-inner"
      >
        {children}
      </motion.div>
    </div>
  );
}
