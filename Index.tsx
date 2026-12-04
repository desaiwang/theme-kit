"use client";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import styles from "./arcade.module.css";

export type IndexRow = {
  num: string;
  title: string;
  kind?: string;
  year?: string;
  href: string;
  image?: string;
  imageAlt?: string;
  tone?: string; // fallback tile colour when the image is missing
  preview?: string; // text shown beside the row when there is no image (e.g. a note's abstract)
};

export type IndexGroup = { id: string; label: string; href?: string; rows: IndexRow[] };

type Active = { row: IndexRow; el: HTMLElement } | null;

/*
 * Labels sit in col 1, rows across cols 3–4. Hovering a row shows its image (or, for notes,
 * its abstract) from just right of the labels through col 2, centred on the row and kept inside the index.
 */
export default function Index({
  groups,
  className = "",
  /** Show the type column (Product, Data, a note's first tag…). Off by default: rows read number, title, date. */
  showKind = false,
  /**
   * Let the hover image run past the bottom of the index instead of being held inside it.
   * For a short index the image is taller than the rows, so clamping it pins every row's
   * image to the same place; bleeding lets it centre properly and spill into whatever sits
   * below. Off by default — a long index would spill into the footer.
   */
  bleed = false,
  /**
   * Keep an image on screen even when nothing is hovered, instead of an empty column.
   * Before the first hover it shows the newest row with an image, sitting at the top of the
   * column beside that row; from then on it holds whatever was last pointed at rather than
   * emptying, so the index always has a picture and hovering only changes which one.
   * Off by default: a site whose index is mostly text wants the column to stay quiet.
   */
  restingImage = false,
  /**
   * With restingImage, step through the rows on a timer while nothing is hovered, so the column
   * shows the whole index rather than only its newest row. Hovering takes over and the cycle
   * picks up again on leaving. Milliseconds; omit it and the resting image stays put.
   */
  cycleMs,
}: {
  groups: IndexGroup[];
  className?: string;
  showKind?: boolean;
  bleed?: boolean;
  restingImage?: boolean;
  cycleMs?: number;
}) {
  const colRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<Active>(null);
  const [top, setTop] = useState(0);
  const [broken, setBroken] = useState<Record<string, boolean>>({});

  // what the column falls back to under restingImage, newest first
  const shots = restingImage ? groups.flatMap((g) => g.rows).filter((r) => r.image) : [];
  const [restAt, setRestAt] = useState(0);

  /*
   * The resting cycle. It is paused while a row is hovered — `active` is a dependency, so the
   * timer is torn down on enter and started again on leave. The tick checks the column still has
   * a layout box: narrow screens hide it, and a hidden column should not be re-rendering.
   */
  useEffect(() => {
    if (!cycleMs || shots.length < 2 || active) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => {
      if (colRef.current?.offsetParent) setRestAt((i) => (i + 1) % shots.length);
    }, cycleMs);
    return () => clearInterval(t);
  }, [cycleMs, shots.length, active]);

  const row = active?.row ?? shots[restAt % (shots.length || 1)];
  const showImage = !!row?.image;
  const showText = !!row && !showImage && !!row.preview;

  /*
   * Travel needs somewhere to go: a box can only slide as far as `lowest` before its bottom
   * leaves the column. restingImage gives the column the tile's own 4 / 3 ratio, so for an image
   * that gap is exactly zero and the tile can only ever sit at the top — the measuring below is
   * skipped rather than run to arrive at 0. A preview is shorter than the column, so it still
   * travels, as does every tile on a hover-only index, where the column is as tall as the rows.
   */
  const pinned = restingImage && showImage;

  // after React has rendered the hovered row's image or text, centre that box on the row
  useLayoutEffect(() => {
    if (pinned) return;
    const box = showImage ? imgRef.current : showText ? textRef.current : null;
    if (!active || !box || !colRef.current) return;
    const col = colRef.current.getBoundingClientRect();
    const r = active.el.getBoundingClientRect();
    const t = r.top - col.top + r.height / 2 - box.offsetHeight / 2;
    const lowest = bleed ? Infinity : colRef.current.offsetHeight - box.offsetHeight;
    setTop(Math.max(0, Math.min(t, lowest)));
  }, [active, showImage, showText, bleed, pinned]);

  /*
   * What the tile mounts. A resting cycle mounts every photo at once and a tick only moves which
   * one is opaque, so the step cross-fades between two images that are already decoded; one
   * <img> whose src is replaced can neither fade nor be fetched before it is wanted. A
   * hover-only index keeps the single tile: mounting the whole index would fetch every photo on
   * load for a column that may never be pointed at.
   */
  const tiles = shots.length > 1 ? shots : row?.image ? [row] : [];
  const stacked = tiles.length > 1;

  // the hover column starts just past the longest section label
  const labelChars = Math.max(...groups.map((g) => g.label.length));

  const show = (r: IndexRow, el: HTMLElement) => setActive(r.image || r.preview ? { row: r, el } : null);

  return (
    <section className={`${styles.index} ${styles.g4} ${className}`}>
      <div
        className={`${styles.imageCol} ${bleed ? styles.imageColBleed : ""} ${restingImage ? styles.imageColRest : ""}`}
        ref={colRef}
        aria-hidden="true"
        style={{ "--label-chars": labelChars } as React.CSSProperties}
      >
        <div
          ref={imgRef}
          className={styles.hov}
          data-on={showImage}
          style={{ top: showImage && !pinned ? top : 0, background: row?.tone }}
        >
          {tiles.map((r, i) =>
            broken[r.image!] ? null : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                // stacked, each photo is its own element; alone, one element whose src is
                // swapped, so the tile holds the last picture until the next one has decoded
                key={stacked ? r.image : "solo"}
                src={r.image}
                alt=""
                data-on={r.image === row?.image}
                // the train widget is a transparent PNG
                style={{ background: r.tone }}
                loading={i === 0 ? "eager" : "lazy"}
                onError={() => setBroken((b) => ({ ...b, [r.image!]: true }))}
              />
            ),
          )}
          {row?.image && broken[row.image] ? <span className={styles.hovFallback}>{row.title}</span> : null}
        </div>
        <div ref={textRef} className={styles.hovText} data-on={showText} style={{ top: showText ? top : 0 }}>
          {showText ? row.preview : null}
        </div>
      </div>

      <div className={styles.groups}>
        {groups.map((g) => (
          <div key={g.id} id={g.id} className={styles.group}>
            {g.href ? <h2><Link href={g.href}>{g.label}</Link></h2> : <h2>{g.label}</h2>}
            {g.rows.map((r) => {
              const external = r.href.startsWith("http");
              const content = (
                <>
                  <span className={styles.num}>{r.num}</span>
                  <span className={styles.title} data-wide={!showKind || undefined}>{r.title}</span>
                  {showKind && r.kind && <span className={styles.kind}>{r.kind}</span>}
                  {r.year && <span className={styles.year}>{r.year}</span>}
                </>
              );
              const props = {
                className: styles.row,
                onMouseEnter: (e: React.MouseEvent<HTMLElement>) => show(r, e.currentTarget),
                onFocus: (e: React.FocusEvent<HTMLElement>) => show(r, e.currentTarget),
                onMouseLeave: () => setActive(null),
                onBlur: () => setActive(null),
              };
              return external ? (
                <a key={r.href} href={r.href} target="_blank" rel="noopener noreferrer" {...props}>{content}</a>
              ) : (
                <Link key={r.href} href={r.href} {...props}>{content}</Link>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}
