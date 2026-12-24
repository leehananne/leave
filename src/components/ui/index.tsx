"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode, type ButtonHTMLAttributes } from "react";
import { Icon, type IconName } from "./Icon";

export { Icon } from "./Icon";
export type { IconName } from "./Icon";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/* ---------- Button ---------- */
type Variant = "primary" | "secondary" | "accent" | "ghost" | "glass";
interface BtnLook {
  variant?: Variant;
  size?: "sm" | "lg";
  block?: boolean;
  icon?: IconName;
  iconEnd?: IconName;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}
const btnClass = ({ variant, size, block, className }: BtnLook) =>
  cx("sdw-btn", variant && `sdw-btn--${variant}`, size && `sdw-btn--${size}`, block && "sdw-btn--block", className);

export function Button({ variant, size, block, icon, iconEnd, className, style, children, ...rest }: BtnLook & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={btnClass({ variant, size, block, className })} style={style} {...rest}>
      {icon && <Icon name={icon} />}
      {children}
      {iconEnd && <Icon name={iconEnd} />}
    </button>
  );
}

export function LinkButton({ href, variant, size, block, icon, iconEnd, className, style, onClick, children }: BtnLook & { href: string; onClick?: () => void }) {
  return (
    <Link href={href} className={btnClass({ variant, size, block, className })} style={style} onClick={onClick}>
      {icon && <Icon name={icon} />}
      {children}
      {iconEnd && <Icon name={iconEnd} />}
    </Link>
  );
}

/** `mark` puts a dot on it: something new is behind it. Say so in the label too. */
export function IconButton({ icon, label, variant, small, href, mark, disabled, onClick }: {
  icon: IconName; label: string; variant?: "primary" | "ghost"; small?: boolean; href?: string; mark?: boolean; disabled?: boolean; onClick?: () => void;
}) {
  const cls = cx("sdw-iconbtn", variant && `sdw-iconbtn--${variant}`, small && "sdw-iconbtn--sm", mark && "lv-marked");
  if (href) return <Link className={cls} href={href} aria-label={label}><Icon name={icon} /></Link>;
  return <button type="button" className={cls} aria-label={label} disabled={disabled} onClick={onClick}><Icon name={icon} /></button>;
}

/** The accent orb: Add trip only. */
export function Orb({ href, label = "Add trip" }: { href: string; label?: string }) {
  return (
    <Link className="sdw-orb" href={href} aria-label={label} style={{ width: 76, height: 76, fontSize: 13 }}>
      <Icon name="plus" size="lg" />
      {label}
    </Link>
  );
}

/* ---------- Chips, pills ---------- */
export function Chip({ kind, icon, children, style }: { kind?: "outline" | "holiday" | "info" | "stale"; icon?: IconName; children: ReactNode; style?: CSSProperties }) {
  return (
    <span className={cx("sdw-chip", kind && `sdw-chip--${kind}`)} style={style}>
      {icon && <Icon name={icon} size="sm" />}
      {children}
    </span>
  );
}

export function ChipButton({ children, onClick, icon, pressed }: { children: ReactNode; onClick?: () => void; icon?: IconName; pressed?: boolean }) {
  return (
    <button type="button" className="sdw-chip sdw-chip--outline" style={{ height: 36, padding: "0 14px" }} onClick={onClick} aria-pressed={pressed}>
      {icon && <Icon name={icon} size="sm" />}
      {children}
    </button>
  );
}

/* ---------- Segmented control ---------- */
export function Segmented<T extends string>({ label, options, value, onChange, style }: {
  label: string; options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; style?: CSSProperties;
}) {
  return (
    <div className="sdw-seg" role="group" aria-label={label} style={style}>
      {options.map((o) => (
        <button key={o.value} type="button" className="sdw-seg__item" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ---------- Title tabs ---------- */
export function TitleTabs({ label, tabs }: { label: string; tabs: { label: string; count?: number; href: string; selected: boolean }[] }) {
  return (
    <div className="sdw-titletabs" role="tablist" aria-label={label}>
      {tabs.map((t) => (
        <Link key={t.label} className="sdw-titletabs__item" role="tab" aria-selected={t.selected} href={t.href} replace>
          {t.label}
          {t.count != null && <sup>{t.count}</sup>}
        </Link>
      ))}
    </div>
  );
}

/* ---------- Form controls ---------- */
export function Switch({ id, checked, onChange, children }: { id: string; checked: boolean; onChange: (v: boolean) => void; children?: ReactNode }) {
  return (
    <label className="sdw-switch" htmlFor={id}>
      <input id={id} type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {children}
    </label>
  );
}

export function Slider({ id, label, value, min, max, step, format, onChange }: {
  id: string; label: string; value: number; min: number; max: number; step: number; format: (v: number) => string; onChange: (v: number) => void;
}) {
  return (
    <div className="sdw-field">
      <div className="sdw-range-row">
        <label className="sdw-field__label" htmlFor={id}>{label}</label>
        <output className="price-m" htmlFor={id}>{format(value)}</output>
      </div>
      <input
        className="sdw-range" id={id} type="range" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ "--p": `${((value - min) / (max - min)) * 100}%` } as CSSProperties}
      />
    </div>
  );
}

export function Stepper({ value, label, less, more, onLess, onMore, width = 76, disabled }: {
  value: ReactNode; label: string; less: string; more: string; onLess: () => void; onMore: () => void; width?: number; disabled?: boolean;
}) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }} role="group" aria-label={label}>
      <IconButton icon="minus" label={less} small disabled={disabled} onClick={onLess} />
      <output aria-live="polite" style={{ minWidth: width, textAlign: "center", font: "600 20px/24px var(--font-sans)", fontVariantNumeric: "tabular-nums" }}>{value}</output>
      <IconButton icon="plus" label={more} small disabled={disabled} onClick={onMore} />
    </div>
  );
}

/* ---------- Bars ---------- */
/** The way back to the trips list. A pill, so it reads as a button rather than a title (D-029). */
export function HomeLink({ href = "/", label = "Trips", className }: { href?: string; label?: string; className?: string }) {
  return <LinkButton href={href} variant="secondary" size="sm" icon="house" className={cx("lv-home", className)}>{label}</LinkButton>;
}

export function TopBar({ back, title, right }: { back?: { href: string; label: string; chevron?: boolean; home?: boolean }; title?: ReactNode; right?: ReactNode }) {
  return (
    <div className="sdw-topbar">
      {back?.home ? <HomeLink href={back.href} label={back.label} /> : back ? (
        <Link className="sdw-topbar__link" href={back.href}>
          {back.chevron !== false && <Icon name="chevron-left" />}
          {back.label}
        </Link>
      ) : <span />}
      {title && <span className="title">{title}</span>}
      {right ?? <span />}
    </div>
  );
}

/* ---------- Feedback ---------- */
export function Banner({ kind, icon, title, children, action }: {
  kind: "info" | "stale" | "error"; icon: IconName | string; title?: string; children: ReactNode; action?: ReactNode;
}) {
  return (
    <div className={`sdw-banner sdw-banner--${kind}`} role="status">
      <Icon name={icon} />
      <div className="sdw-banner__body">
        {title && <span className="sdw-banner__title">{title}</span>}
        {children}
      </div>
      {action}
    </div>
  );
}

/** Expressive doodle (CSS mask over ink). Decorative, never the only label: buttons that use one also have words (D-020). */
export function Doodle({ name, size = 120, width, height, className, style }: {
  name: string; size?: number; width?: number; height?: number; className?: string; style?: CSSProperties;
}) {
  return (
    <i
      className={cx("sdw-doodle", className)}
      aria-hidden="true"
      style={{ "--d": `url('/doodles/${name}.svg')`, width: width ?? size, height: height ?? size, ...style } as CSSProperties}
    />
  );
}

export function Skeleton({ width, height, radius }: { width: number | string; height: number; radius?: number }) {
  return <span className="sdw-skel" style={{ display: "block", width, height, borderRadius: radius }} aria-hidden="true" />;
}

/* ---------- Toast ---------- */
/** `const toast = useToast(); toast.show("…"); … {toast.node}` */
export function useToast(ms = 3200) {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), ms);
    return () => clearTimeout(t);
  }, [msg, ms]);
  const show = useCallback((m: string) => setMsg(m), []);
  const node = (
    <div className="lv-toast" aria-live="polite">
      {msg && <div className="sdw-toast" role="status">{msg}</div>}
    </div>
  );
  return { show, node };
}

/* ---------- Sheet ---------- */
interface SheetLook {
  title: string;
  labelId: string;
  children: ReactNode;
  height?: string;
  closeLabel?: string;
  /** Top right, opposite Close. */
  right?: ReactNode;
  /** Stays put under the scrolling body. */
  footer?: ReactNode;
  /** The title as a large heading, with no Close beside it: give it a button that closes it in `footer`. */
  big?: boolean;
}

/** A sheet with its own URL closes with a link (`closeHref`); one opened from a form closes with `onClose` and keeps what's typed. */
export function Sheet(props: SheetLook & ({ closeHref: string } | { onClose: () => void })) {
  return "onClose" in props ? <DialogSheet {...props} /> : <LinkSheet {...props} />;
}

/** Rendered with the page, so it opens before any script runs. Focus moves in and back out, and Escape closes it. */
function LinkSheet({ closeHref, ...look }: SheetLook & { closeHref: string }) {
  const ref = useRef<HTMLElement>(null);
  const router = useRouter();
  useEffect(() => {
    const before = document.activeElement;
    ref.current?.focus();
    return () => {
      if (before instanceof HTMLElement && before.isConnected) before.focus();
    };
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") router.replace(closeHref, { scroll: false });
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [router, closeHref]);
  return (
    <div className="lv-sheet-layer">
      <Link href={closeHref} className="sdw-scrim lv-scrim" aria-label="Close" tabIndex={-1} scroll={false} />
      <section ref={ref} tabIndex={-1} className="sdw-sheet lv-sheet" role="dialog" aria-modal="true" aria-labelledby={look.labelId} style={{ maxHeight: look.height, outline: "none" }}>
        <SheetContent {...look} close={<Link className="sdw-topbar__link" href={closeHref} scroll={false}>{look.closeLabel ?? "Close"}</Link>} />
      </section>
    </div>
  );
}

/** A native modal dialog: the browser keeps focus inside and closes it on Escape. */
function DialogSheet({ onClose, ...look }: SheetLook & { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current, before = document.activeElement;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      dialog?.close();
      if (before instanceof HTMLElement && before.isConnected) before.focus();
    };
  }, []);
  return (
    <dialog ref={ref} className="lv-sheet-layer lv-dialog" aria-labelledby={look.labelId} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <div className="sdw-scrim lv-scrim" onClick={onClose} />
      <section className="sdw-sheet lv-sheet" style={{ maxHeight: look.height }}>
        <SheetContent {...look} close={<button type="button" className="sdw-topbar__link" onClick={onClose}>{look.closeLabel ?? "Close"}</button>} />
      </section>
    </dialog>
  );
}

function SheetContent({ title, labelId, children, right, footer, big, close }: SheetLook & { close: ReactNode }) {
  return (
    <>
      <header className="sdw-sheet__head" style={{ paddingTop: 28, paddingBottom: big ? 6 : 14 }}>
        <span className="sdw-sheet__grab" aria-hidden="true" style={{ top: 10 }} />
        {!big && close}
        <h2 className={big ? "display-m" : "title"} id={labelId} style={{ margin: 0 }}>{title}</h2>
        {!big && (right ?? <span style={{ width: 40 }} />)}
      </header>
      <div className="sdw-sheet__body lv-sheet__body">{children}</div>
      {footer && <div className="lv-sheet__foot">{footer}</div>}
    </>
  );
}
