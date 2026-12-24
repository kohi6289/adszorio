"use client";

import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

/**
 * Keeps an account page current without a reload: re-fetches the server data every `seconds` while the tab is
 * visible, and straight away when the customer comes back to the tab. Shows when it last checked.
 */
export function AutoRefresh({ seconds = 30 }: { seconds?: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [checkedAt, setCheckedAt] = useState<number | null>(null);
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const refresh = () => start(() => { router.refresh(); setCheckedAt(Date.now()); });
    const first = setTimeout(() => setCheckedAt(Date.now()), 0);
    const tick = setInterval(() => {
      setNow(Date.now());
      if (document.visibilityState === "visible") refresh();
    }, seconds * 1000);
    const clock = setInterval(() => setNow(Date.now()), 5000);
    const onVisible = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { clearTimeout(first); clearInterval(tick); clearInterval(clock); document.removeEventListener("visibilitychange", onVisible); };
  }, [router, seconds]);

  const ago = checkedAt && now ? Math.max(0, Math.round((now - checkedAt) / 1000)) : 0;
  return (
    <button
      type="button"
      onClick={() => start(() => { router.refresh(); setCheckedAt(Date.now()); })}
      className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md px-2 text-xs text-fg-muted hover:bg-surface-2 hover:text-fg"
      title="Refresh now"
    >
      <RefreshCw aria-hidden className={`size-3.5 ${pending ? "animate-spin" : ""}`} />
      <span aria-live="polite">{pending ? "Checking for updates…" : ago < 10 ? "Up to date" : `Checked ${ago < 60 ? `${ago}s` : `${Math.round(ago / 60)} min`} ago`}</span>
    </button>
  );
}
