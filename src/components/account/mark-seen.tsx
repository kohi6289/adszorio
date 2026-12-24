"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { markOrderSeen } from "@/lib/customer/auth-actions";

/** After the customer has seen an updated order, clear its badge (and the count in the account tabs). */
export function MarkSeen({ code, active }: { code: string; active: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const t = setTimeout(() => { markOrderSeen(code).then(() => router.refresh()).catch(() => {}); }, 1500);
    return () => clearTimeout(t);
  }, [code, active, router]);
  return null;
}
