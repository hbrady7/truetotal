"use client";

import { useEffect } from "react";

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
type Early = Record<string, string | boolean>;

/**
 * Runs as soon as the page arrives, before the scripts load: remembers what someone types or picks
 * into a field with an id. Safari resets those fields when the page comes alive (Chrome keeps them),
 * so a form could look empty, or look filled in while the page ignores it.
 */
export const EARLY_INPUT_SCRIPT =
  'window.__ttEarly={};["input","change"].forEach(function(n){addEventListener(n,function(e){var t=e.target;if(window.__ttEarly&&t&&t.id&&/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)&&t.type!=="file"){window.__ttEarly[t.id]=t.type==="checkbox"||t.type==="radio"?t.checked:t.value}},true)})';

/** React only notices a change it didn't make itself, so reset through the element first. */
function sendValue(el: Field, value: string) {
  if (el instanceof HTMLSelectElement) {
    el.value = value;
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return;
  }
  const setValue = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")?.set;
  el.value = value === "" ? " " : "";
  setValue?.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

/** True once React has hydrated this element (it keeps its props on the node). */
const hydrated = (el: Element) => Object.keys(el).some((key) => key.startsWith("__reactProps"));

function restore(el: Field, value: string | boolean) {
  if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")) {
    // A radio that was picked early (the one it replaced fixes itself); a checkbox either way.
    if (el.checked === value || (el.type === "radio" && !value)) return;
    el.checked = !value;
    el.click();
  } else if (typeof value === "string") {
    // Even if the field still shows it (Firefox keeps it), React may not have it yet.
    sendValue(el, value);
  }
}

/**
 * Once the page is alive, gives React what was typed or picked before it was. Parts of a page come
 * alive at different moments, so each field waits until React has taken it over.
 */
export function InputRescue() {
  useEffect(() => {
    const w = window as Window & { __ttEarly?: Early | null };
    let pending = Object.entries(w.__ttEarly ?? {});
    w.__ttEarly = null;
    let tries = 0;
    let timer = 0;
    const tick = () => {
      pending = pending.filter(([id, value]) => {
        const el = document.getElementById(id) as Field | null;
        if (!el) return false;
        if (!hydrated(el)) return true;
        restore(el, value);
        return false;
      });
      tries += 1;
      if (pending.length > 0 && tries < 100) timer = window.setTimeout(tick, 100);
    };
    tick();
    return () => window.clearTimeout(timer);
  }, []);
  return null;
}
