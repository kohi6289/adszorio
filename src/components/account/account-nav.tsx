"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export function AccountNav({ unread }: { unread: number }) {
  const path = usePathname();
  const tabs = [
    { href: "/account", label: "My orders", active: path === "/account" || path.startsWith("/account/orders"), count: unread },
    { href: "/account/profile", label: "Profile & security", active: path.startsWith("/account/profile"), count: 0 },
  ];
  return (
    <nav aria-label="Account" className="mt-6 border-b border-border">
      <ul className="-mb-px flex gap-1 overflow-x-auto">
        {tabs.map((t) => (
          <li key={t.href}>
            <Link
              href={t.href}
              aria-current={t.active ? "page" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center gap-2 border-b-2 px-3 text-[0.9375rem] font-medium whitespace-nowrap transition-colors",
                t.active ? "border-brand text-fg" : "border-transparent text-fg-muted hover:text-fg",
              )}
            >
              {t.label}
              {t.count > 0 && (
                <span className="grid min-w-5 place-items-center rounded-full bg-brand px-1.5 text-[0.6875rem] leading-5 font-bold text-brand-fg">
                  {t.count}<span className="sr-only">{t.count === 1 ? " order has" : " orders have"} new updates</span>
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
