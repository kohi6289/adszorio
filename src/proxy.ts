import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { CURRENCY_COOKIE, currencyForCountry } from "@/lib/currency";

// Next 16 "proxy" (formerly middleware).
//  1. Public pages: pick a default display currency from the visitor's country (Vercel geo header)
//     on the first visit. A visitor's own choice (cookie) always wins.
//  2. /admin and /account: keep the Supabase login session fresh and bounce signed-out visitors to the right
//     login page. /order and the login pages also refresh it (order form prefill, "already signed in").
//     (Real authorisation happens again on the server in every admin/account page and action.)
const SUPPORTED = ["USD", "EUR", "GBP", "CAD", "AUD", "AED"];
const SESSION_PATHS = ["/admin", "/account", "/order", "/login", "/signup"];

export async function proxy(request: NextRequest) {
  // First visit: no currency cookie yet. Tell this render the default, and remember it.
  const currency = request.cookies.has(CURRENCY_COOKIE) ? null : currencyForCountry(request.headers.get("x-vercel-ip-country"), SUPPORTED);
  const headers = new Headers(request.headers);
  if (currency) headers.set("x-adz-currency", currency);
  const next = () => {
    const res = NextResponse.next({ request: { headers } });
    if (currency) res.cookies.set(CURRENCY_COOKIE, currency, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
    return res;
  };

  const path = request.nextUrl.pathname;
  if (!SESSION_PATHS.some((p) => path === p || path.startsWith(`${p}/`))) return next();
  return withSession(request, headers, next);
}

async function withSession(request: NextRequest, headers: Headers, next: () => NextResponse) {
  let response = next();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return response;

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        // Refreshed session: pass the new cookies to this render (request) and to the browser (response).
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        headers.set("cookie", request.cookies.toString());
        response = next();
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const { data: { user } } = await supabase.auth.getUser();
  const path = request.nextUrl.pathname;
  if (!user && path.startsWith("/admin") && path !== "/admin/login") return NextResponse.redirect(new URL("/admin/login", request.url));
  if (!user && path.startsWith("/account")) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", path + request.nextUrl.search);
    return NextResponse.redirect(login);
  }
  return response;
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\.[a-z0-9]+$).*)"],
};
