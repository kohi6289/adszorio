import { Check, CircleSlash } from "lucide-react";
import { STAGES, type Journey } from "@/lib/customer/journey";
import { cn } from "@/lib/utils";

/** Four-step tracker: Order placed → Payment → In progress → Delivered. */
export function Stepper({ j, compact = false }: { j: Journey; compact?: boolean }) {
  if (j.stopped) {
    return (
      <p className="flex items-center gap-2 text-sm font-medium text-fg-muted">
        <CircleSlash aria-hidden className="size-4" />{j.headline}
      </p>
    );
  }
  return (
    <ol className="flex w-full items-start" aria-label="Order progress">
      {STAGES.map((name, i) => {
        const done = i < j.stage;
        const current = i === j.stage;
        return (
          <li key={name} className="relative flex flex-1 flex-col items-center text-center" aria-current={current ? "step" : undefined}>
            {i > 0 && <span aria-hidden className={cn("absolute top-3 right-1/2 h-0.5 w-full -translate-y-1/2", i <= j.stage ? "bg-brand" : "bg-border")} />}
            <span
              className={cn(
                "relative z-10 grid size-6 place-items-center rounded-full border-2 text-[0.6875rem] font-bold",
                done && "border-brand bg-brand text-brand-fg",
                current && "border-brand bg-bg text-brand ring-4 ring-brand/15",
                !done && !current && "border-border-strong bg-bg text-fg-subtle",
              )}
            >
              {done ? <Check aria-hidden className="size-3.5" strokeWidth={3} /> : i + 1}
              {current && <span aria-hidden className="absolute inset-0 animate-ping rounded-full border-2 border-brand opacity-30 motion-reduce:hidden" />}
            </span>
            <span className={cn("mt-1.5 leading-tight", compact ? "text-[0.6875rem]" : "text-xs sm:text-sm", done || current ? "font-semibold text-fg" : "text-fg-muted")}>
              {name}
              <span className="sr-only">{done ? " (done)" : current ? " (current step)" : ""}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function ProgressBar({ delivered, total, percent }: { delivered: number; total: number; percent: number }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-fg-muted">Delivered so far</span>
        <span className="font-mono font-semibold text-fg">{delivered.toLocaleString("en-US")} / {total.toLocaleString("en-US")}</span>
      </div>
      <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="Delivery progress">
        <div className="h-full rounded-full bg-brand transition-[width] duration-700" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

export function NewBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-brand px-2 py-0.5 text-[0.6875rem] font-bold text-brand-fg uppercase">
      <span aria-hidden className="size-1.5 animate-pulse rounded-full bg-current" />New update
    </span>
  );
}

export function Flash({ tone = "success", children }: { tone?: "success" | "error" | "info"; children: React.ReactNode }) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "rounded-md border px-4 py-3 text-sm font-medium",
        tone === "success" && "border-success/30 bg-success/10 text-success",
        tone === "error" && "border-danger/30 bg-danger/10 text-danger",
        tone === "info" && "border-border bg-surface-2 text-fg",
      )}
    >
      {children}
    </p>
  );
}
