"use client";

import { useEffect } from "react";
import { keyboardHeight } from "@/lib/keyboard";

/** Containers that keep their place while someone types (app.css → Typing). */
const FIXED = ".lv-fit, .lv-fit-m, .lv-sheet";
const TYPED = "textarea, input:not([type=checkbox], [type=radio], [type=range], [type=date], [type=time])";

type Field = HTMLInputElement | HTMLTextAreaElement;
const fixedField = (el: Element | null | undefined) => (el?.matches(TYPED) && el.closest(FIXED) ? (el as Field) : null);

/**
 * Keeps one-screen pages and sheets still while the on-screen keyboard is up (D-024). iOS lays the keyboard over the
 * page and drags the whole page up to show the field. Here the page stays, and its height shrinks to the part still
 * visible, so only what sits at the bottom moves. Android shrinks the page itself (interactiveWidget in layout.tsx).
 */
export function KeyboardFit() {
  useEffect(() => {
    const view = window.visualViewport, root = document.documentElement;
    if (!view) return;

    const fit = () => {
      const covered = keyboardHeight(root.clientHeight, view);
      const wasOpen = root.hasAttribute("data-keyboard");
      root.toggleAttribute("data-keyboard", covered > 0);
      root.style.setProperty("--keyboard", `${covered}px`);
      root.style.setProperty("--visible-h", `${Math.round(view.height * view.scale)}px`);
      const field = fixedField(document.activeElement);
      if (!covered || !field) return;
      if (!wasOpen) field.scrollIntoView({ block: "nearest" });
      // Reached without a tap (the keyboard's arrows, a screen reader), so Safari has dragged the page: put it back.
      if (view.scale === 1 && (view.offsetTop > 0 || window.scrollY > 0)) window.scrollTo(0, 0);
    };
    fit();
    view.addEventListener("resize", fit);
    view.addEventListener("scroll", fit);

    // A tap makes Safari drag the page before anything here can stop it, so focus the field ourselves, without that.
    let start: Touch | undefined;
    const onStart = (e: TouchEvent) => {
      start = e.touches.length === 1 ? e.touches[0] : undefined;
    };
    const onEnd = (e: TouchEvent) => {
      const end = e.changedTouches[0], from = start;
      start = undefined;
      if (!from || !(e.target instanceof Element) || Math.hypot(end.clientX - from.clientX, end.clientY - from.clientY) > 10) return;
      const field = fixedField(e.target.closest("label")?.control ?? e.target);
      if (!field || field.disabled || field === document.activeElement) return;
      e.preventDefault();
      field.focus({ preventScroll: true });
      // Null for email and number fields, which don't let a page move the caret.
      if (field.selectionStart !== null) field.setSelectionRange(field.value.length, field.value.length);
    };
    const ios = CSS.supports("-webkit-touch-callout", "none");
    if (ios) {
      document.addEventListener("touchstart", onStart, { passive: true });
      document.addEventListener("touchend", onEnd, { passive: false });
    }
    return () => {
      view.removeEventListener("resize", fit);
      view.removeEventListener("scroll", fit);
      document.removeEventListener("touchstart", onStart);
      document.removeEventListener("touchend", onEnd);
    };
  }, []);
  return null;
}
