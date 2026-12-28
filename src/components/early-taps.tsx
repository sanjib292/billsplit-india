"use client";

import { useEffect } from "react";

declare global {
  interface Window {
    takeEarlyTaps?: () => Element[];
  }
}

/**
 * On a slow phone the page shows seconds before its code arrives, and a tap in between would be
 * lost. This script holds those taps, and EarlyTaps plays them once the buttons work.
 */
const HOLD_TAPS = `(() => {
  const held = new Set();
  const hold = (event) => {
    const button = event.target.closest && event.target.closest("button");
    if (!button) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    held.add(button);
  };
  addEventListener("click", hold, true);
  window.takeEarlyTaps = () => (removeEventListener("click", hold, true), [...held]);
})()`;

export function EarlyTaps() {
  useEffect(() => {
    const held = window.takeEarlyTaps?.() ?? [];
    delete window.takeEarlyTaps;
    void (async () => {
      for (const button of held) {
        if (button instanceof HTMLElement && button.isConnected) button.click();
        await new Promise((resolve) => setTimeout(resolve)); // The next tap may rely on this one.
      }
    })();
    for (const input of document.querySelectorAll<HTMLInputElement>("input[type=file]")) {
      if (input.files?.length) input.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }, []);
  return <script dangerouslySetInnerHTML={{ __html: HOLD_TAPS }} />;
}
