"use client";

import { useEffect, useEffectEvent, useState } from "react";

const QUICK = 3000;
const SLOW = 10_000;
/** Checks with nothing new before slowing down, about two minutes, and before stopping, about 17. */
const SLOW_AFTER = 40;
const STOP_AFTER = 130;

/**
 * Checks for news while the page is on screen. The free database only stays awake while someone is
 * asking, so a phone left on the table stops asking, and starts again when it is touched.
 *
 * `check` returns true if something was new.
 */
export function usePolling(active: boolean, check: () => Promise<boolean>): void {
  const run = useEffectEvent(check);
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let quiet = 0;
    let over = false;
    const tick = async () => {
      if (document.visibilityState === "hidden") return;
      const news = await run();
      if (over) return;
      quiet = news ? 0 : quiet + 1;
      if (quiet < STOP_AFTER) timer = setTimeout(tick, quiet < SLOW_AFTER ? QUICK : SLOW);
    };
    const wake = () => {
      if (quiet >= SLOW_AFTER) setRound((current) => current + 1);
    };
    const back = () => {
      if (document.visibilityState === "visible") setRound((current) => current + 1);
      else clearTimeout(timer);
    };
    void tick();
    document.addEventListener("visibilitychange", back);
    window.addEventListener("pointerdown", wake);
    window.addEventListener("online", back);
    return () => {
      over = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("online", back);
    };
  }, [active, round]);
}
