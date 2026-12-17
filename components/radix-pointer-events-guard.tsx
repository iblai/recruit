"use client";
import { useEffect } from "react";

// Waiting on the SDK's dialogs closing cleanly (spec.md, Waiting): a bundled Radix dialog can tear
// down leaving `body { pointer-events: none }` and stray `inert` / `aria-hidden` on its siblings,
// and the whole app stops taking clicks. Clears the lock only when no dialog or popup is open, Base
// UI's (`data-base-ui-inert` on the page around it) included. Delete with the SDK's fix.
const OPEN =
  '[role="dialog"][data-state="open"],[role="alertdialog"][data-state="open"],[data-radix-popper-content-wrapper],[data-base-ui-inert]';
function recover() {
  if (document.querySelector(OPEN)) return;
  if (document.body.style.pointerEvents === "none") document.body.style.pointerEvents = "";
  for (const el of Array.from(document.body.children)) {
    if (el.hasAttribute("inert")) el.removeAttribute("inert");
    if (el.getAttribute("aria-hidden") === "true") el.removeAttribute("aria-hidden");
  }
}
export function RadixPointerEventsGuard() {
  useEffect(() => {
    recover();
    const mo = new MutationObserver(recover);
    mo.observe(document.body, {
      attributes: true,
      attributeFilter: ["style", "inert", "aria-hidden"],
      childList: true,
      subtree: true,
    });
    const onDown = () => recover();
    document.addEventListener("pointerdown", onDown, true);
    return () => {
      mo.disconnect();
      document.removeEventListener("pointerdown", onDown, true);
    };
  }, []);
  return null;
}
