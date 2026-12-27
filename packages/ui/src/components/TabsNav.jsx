import React, { useRef } from "react";
import { motion } from "motion/react";
import { SPRING_PILL } from "./MotionPrimitives.jsx";

export function TabsNav({ tabs, activeId, onChange }) {
  const btnRefs = useRef([]);

  const handleKeyDown = (event, index) => {
    let next = null;
    if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    if (next !== null) {
      event.preventDefault();
      onChange(tabs[next].id);
      btnRefs.current[next]?.focus();
    }
  };

  return (
    <div className="tabs-bar" role="tablist" aria-label="Chức năng chính">
      {tabs.map((tab, idx) => {
        const selected = tab.id === activeId;
        return (
          <button
            key={tab.id}
            ref={(el) => {
              btnRefs.current[idx] = el;
            }}
            id={`tab-${tab.id}`}
            type="button"
            role="tab"
            className="tab-btn"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
          >
            {selected && (
              <motion.span
                layoutId="bk-active-tab-pill"
                className="tab-pill-bg"
                transition={SPRING_PILL}
                aria-hidden="true"
              />
            )}
            <span className="tab-label">{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}
