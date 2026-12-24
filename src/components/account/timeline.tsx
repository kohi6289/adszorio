"use client";

import { useState } from "react";
import { LocalTime } from "@/components/shared/local-time";
import { label } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { StatusEvent } from "@/types/models";

/**
 * Order timeline, newest first. Events after the customer's last visit are marked "New". The first
 * "last visit" time is kept for this page view, so the markers stay after the badge is cleared.
 */
export function Timeline({ history, seenAt }: { history: StatusEvent[]; seenAt: string | null }) {
  const [since] = useState(seenAt);
  const cutoff = since ? new Date(since).getTime() : null;
  const events = [...history].reverse();
  return (
    <ol className="border-l-2 border-border pl-6">
      {events.map((h, i) => {
        const fresh = cutoff !== null && new Date(h.at).getTime() > cutoff;
        return (
          <li key={`${h.at}-${i}`} className="relative pb-5 last:pb-0">
            <span aria-hidden className={cn("absolute top-1.5 -left-[31px] size-3 rounded-full border-2", i === 0 ? "border-brand bg-brand" : "border-border-strong bg-bg")} />
            <p className="flex flex-wrap items-center gap-2 font-semibold">
              {label(h.status)}
              {fresh && <span className="rounded-full bg-brand px-1.5 py-px text-[0.625rem] font-bold text-brand-fg uppercase">New</span>}
            </p>
            {h.note && <p className="text-[0.9375rem] text-fg">{h.note}</p>}
            <p className="text-sm text-fg-muted"><LocalTime iso={h.at} /></p>
          </li>
        );
      })}
    </ol>
  );
}
