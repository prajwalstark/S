"use client";

import { useRef, type PointerEvent } from "react";
import styles from "./gift.module.css";

export type GiftPhase = "idle" | "anticipate" | "open";

function Wall({ side }: { side: "front" | "right" | "back" | "left" }) {
  return (
    <div className={`${styles.wall} ${styles[side]}`}>
      <div className={`${styles.face} ${styles.outer}`}>
        <span className={styles.ribbonV} />
      </div>
      <div className={`${styles.face} ${styles.inner}`} />
    </div>
  );
}

/** The interactive CSS-3D gift used on the reveal screen. */
export function Gift3D({ phase, onActivate, label }: { phase: GiftPhase; onActivate?: () => void; label: string }) {
  const tilt = useRef<HTMLDivElement>(null);
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!tilt.current || e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    tilt.current.style.setProperty("--ty", `${x * 34}deg`);
    tilt.current.style.setProperty("--tx", `${-y * 18}deg`);
  };
  const onLeave = () => {
    tilt.current?.style.setProperty("--ty", "0deg");
    tilt.current?.style.setProperty("--tx", "0deg");
  };

  return (
    <div
      className={styles.scene}
      data-phase={phase}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      onClick={phase === "idle" ? onActivate : undefined}
      role={phase === "idle" && onActivate ? "button" : "img"}
      tabIndex={phase === "idle" && onActivate ? 0 : undefined}
      onKeyDown={(e) => {
        if (phase === "idle" && onActivate && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onActivate();
        }
      }}
      aria-label={label}
      style={{ cursor: phase === "idle" && onActivate ? "pointer" : "default" }}
    >
      <div className={styles.beam} />
      <div className={styles.shadow} />
      <div ref={tilt} className={styles.tilt}>
        <div className={styles.float}>
          <div className={styles.gift} data-phase={phase}>
            <div className={styles.floor} />
            <Wall side="back" />
            <Wall side="left" />
            <Wall side="right" />
            <Wall side="front" />
            <div className={styles.lid}>
              <div className={styles.lidTop}>
                <span className={styles.ribbonV} />
                <span className={styles.ribbonH} />
              </div>
              <div className={`${styles.lidSide} ${styles.front}`}>
                <span className={styles.ribbonV} />
              </div>
              <div className={`${styles.lidSide} ${styles.right}`}>
                <span className={styles.ribbonV} />
              </div>
              <div className={`${styles.lidSide} ${styles.back}`}>
                <span className={styles.ribbonV} />
              </div>
              <div className={`${styles.lidSide} ${styles.left}`}>
                <span className={styles.ribbonV} />
              </div>
              <div className={styles.bow}>
                <div className={styles.bowPlane}>
                  <span className={styles.loop} />
                  <span className={styles.loop} />
                  <span className={styles.knot} />
                </div>
                <div className={styles.bowPlane}>
                  <span className={styles.loop} />
                  <span className={styles.loop} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className={styles.glow} />
    </div>
  );
}
