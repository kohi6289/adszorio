// Customer accounts end to end (headless Chrome + local Supabase + Mailpit). Run against a fresh DB:
//   pnpm db:reset && pnpm admin:create owner@adszorio.local 'LocalAdmin#2026' && pnpm build && pnpm start
// Usage: node e2e/<file>.mjs [baseUrl]   (default http://localhost:3000)
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BASE = process.argv[2] ?? "http://localhost:3000";
const CH = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const chrome = spawn(CH, ["--headless=new", `--user-data-dir=${mkdtempSync(join(tmpdir(), "e2e-"))}`, "--remote-debugging-port=9337", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let targets;
for (let i = 0; i < 50; i++) { try { targets = await (await fetch("http://127.0.0.1:9337/json/list")).json(); break; } catch { await sleep(200); } }
const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let n = 0; const pending = new Map(); const consoleErrors = [];
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result ?? { error: m.error }); pending.delete(m.id); }
  if (m.method === "Runtime.exceptionThrown") consoleErrors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") consoleErrors.push(m.params.args.map((a) => a.value ?? a.description).join(" "));
};
const send = (method, params = {}) => new Promise((r) => { const id = ++n; pending.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
await send("Runtime.enable"); await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });

const ev = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? "eval failed"); return r.result?.value; };
const go = async (path) => { await send("Page.navigate", { url: BASE + path }); await waitFor("document.readyState === 'complete'"); await sleep(600); };
const waitFor = async (expr, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(`!!(${expr})`)) return true; } catch {} await sleep(200); } throw new Error(`Timeout waiting for: ${expr}`); };
// React-friendly value setter
const type = (sel, value) => ev(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) throw new Error('no ' + ${JSON.stringify(sel)});
  const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)});
  el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
const click = (sel) => ev(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) throw new Error('no ' + ${JSON.stringify(sel)}); el.click(); return true; })()`);
const clickText = (tag, text) => ev(`(() => { const el = [...document.querySelectorAll(${JSON.stringify(tag)})].find(e => e.textContent.trim().startsWith(${JSON.stringify(text)}) && e.offsetParent !== null); if (!el) throw new Error('no ${tag} "${text}"'); el.click(); return true; })()`);
const text = () => ev("document.body.innerText");
const results = [];
const step = async (name, fn) => { try { await fn(); results.push(`PASS ${name}`); } catch (e) { results.push(`FAIL ${name}: ${e.message}`); } };

const MAIL = process.env.MAILPIT_URL ?? "http://127.0.0.1:54424";
const stamp = Date.now();
const email = `buyer${stamp}@gmail.com`;
const other = `other${stamp}@gmail.com`;
const PASS1 = "CustPass#2026";
const PASS2 = "NewPass#2026x";
let code1 = "";
let code2 = "";

/** Latest sign-in link Supabase emailed to `to` (local Mailpit). */
async function mailLink(to, kind) {
  for (let i = 0; i < 40; i++) {
    const list = await (await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`)).json();
    for (const m of list.messages ?? []) {
      const full = await (await fetch(`${MAIL}/api/v1/message/${m.ID}`)).json();
      const href = full.HTML?.match(/href="([^"]*\/auth\/callback[^"]*)"/)?.[1]?.replaceAll("&amp;", "&");
      if (href && href.includes(`type=${kind}`)) return href;
    }
    await sleep(500);
  }
  throw new Error(`no ${kind} email for ${to}`);
}
const clearCookies = async () => { await send("Network.enable"); await send("Network.clearBrowserCookies"); };
// Case-insensitive: some labels are CSS-uppercased, and innerText returns them that way.
const has = async (s) => (await text()).toLowerCase().includes(s.toLowerCase());
const expect = async (s, ms = 15000) => waitFor(`document.body.innerText.toLowerCase().includes(${JSON.stringify(s.toLowerCase())})`, ms);
const signIn = async (mail, pass, next = "") => {
  await go(`/login${next}`);
  await type("#l-email", mail); await type("#l-pass", pass);
  await clickText("button", "Sign in");
};

async function placeOrder({ guest }) {
  await go("/order?service=youtube-views-standard&qty=2000");
  await clickText("button", "Continue");
  await waitFor(`document.querySelector('#o-link-video') && !document.querySelector('#o-link-video').closest('section').hidden`);
  await type("#o-link-video", "https://youtu.be/dQw4w9WgXcQ");
  await clickText("button", "Continue");
  await waitFor(`!document.querySelector('#o-name').closest('section').hidden`);
  if (guest) { await type("#o-name", "E2E Buyer"); await type("#o-email", email); }
  await type("#o-country", "GB"); await type("#o-phone", "+44 7911 123456");
  await click("input[name=terms]");
  await clickText("button", "Continue");
  await waitFor(`document.body.innerText.includes('Review your order')`);
  await clickText("button", "Place order");
  await waitFor(`location.pathname === '/order/confirmed'`, 30000);
  return (await text()).match(/ADZ-\d+/)[0];
}

// ---------- customer: guest order, then account ----------
await step("guest order", async () => { code1 = await placeOrder({ guest: true }); });
await step("confirmation page offers an account to guests", async () => { await expect("Create a free account with"); });
await step("signed-out /account goes to sign-in and comes back", async () => {
  await go("/account/profile");
  await waitFor(`location.pathname === '/login' && location.search.includes('next=%2Faccount%2Fprofile')`);
});
await step("Google button hidden while Google isn't configured", async () => {
  if (await has("Continue with Google")) throw new Error("Google button shown without provider");
});
await step("sign up asks to confirm email", async () => {
  await go("/signup");
  await type("#s-name", "E2E Buyer"); await type("#s-email", email); await type("#s-pass", "short");
  await clickText("button", "Create account");
  await expect("Use at least 8 characters.");
  await type("#s-pass", PASS1);
  await clickText("button", "Create account");
  await expect("Check your email", 20000);
});
await step("sign in before confirming explains why it fails", async () => {
  await signIn(email, PASS1);
  await expect("Please confirm your email first");
});
await step("confirmation link signs in and links the guest order", async () => {
  await go((await mailLink(email, "signup")).replace(/^https?:\/\/[^/]+/, ""));
  await waitFor(`location.pathname === '/account'`, 20000);
  await expect("Email confirmed");
  await expect(code1);
  await expect("Waiting for your payment");
  if (!(await has("My orders"))) throw new Error("header/nav missing My orders");
});
await step("order page: what's happening + WhatsApp action", async () => {
  await go(`/account/orders/${code1}`);
  await expect("What’s happening now");
  await expect("Get payment details on WhatsApp");
  await expect("Order placed");
});
await step("signed-in order: email locked, saved to account", async () => {
  await go("/order?service=youtube-views-standard&qty=2000");
  await expect("Signed in as");
  if ((await ev(`document.querySelector('#o-email').value`)) !== email) throw new Error("email not prefilled");
  if (!(await ev(`document.querySelector('#o-email').readOnly`))) throw new Error("email not locked");
  code2 = await placeOrder({ guest: false });
  await expect("View in My orders");
  await clickText("a", "View in My orders");
  await waitFor(`location.pathname === '/account/orders/${code2}'`);
  await go("/account");
  await expect(code1); await expect(code2); await expect("2 orders");
});
await step("profile save gives feedback", async () => {
  await go("/account/profile");
  await type("#p-phone", "12"); await clickText("button", "Save details");
  await expect("doesn't look valid");
  await type("#p-phone", "+44 7911 123456"); await type("#p-country", "GB");
  await clickText("button", "Save details");
  await expect("Saved");
});

// ---------- admin changes the order ----------
await step("admin edits quantity/price, payment, status, progress", async () => {
  await clearCookies();
  await go("/admin/login");
  await type("#a-email", "owner@adszorio.local"); await type("#a-pass", "LocalAdmin#2026");
  await clickText("button", "Sign in");
  await waitFor(`location.pathname === '/admin'`, 30000);
  await go(`/admin/orders?q=${code1}`);
  await ev(`[...document.querySelectorAll('main a')].find(a => a.textContent.trim() === '${code1}').click()`);
  await waitFor(`document.querySelector('form#edit')`);
  if (!(await has("Has an account"))) throw new Error("account link not shown to admin");
  if (await has("Approve order")) { await clickText("button", "Approve order"); await expect("Order approved"); }
  await type("form#edit input[name=quantity]", "2500");
  await click("form#edit input[name=recalc]");
  await type("form#edit input[name=reason]", "Bonus 500 added for the wait.");
  await ev(`document.querySelector('form#edit button[type=submit]').click()`);
  await expect("Order updated (quantity 2,000 → 2,500");
  await type("select[name=payment_status]", "paid");
  await ev(`document.querySelector('select[name=payment_status]').form.querySelector('button[type=submit]').click()`);
  await expect("Payment updated");
  await type("select[name=status]", "in_progress");
  await ev(`document.querySelector('select[name=status]').form.querySelector('button[type=submit]').click()`);
  await expect("Status set to In progress");
  await type("input[name=start_count]", "100"); await type("input[name=delivered_count]", "600");
  await ev(`document.querySelector('input[name=start_count]').form.querySelector('button[type=submit]').click()`);
  await expect("Fulfilment details saved");
});
await step("admin edit rejects a bad link", async () => {
  await type("form#edit textarea[name=target_link]", "not a link");
  await ev(`document.querySelector('form#edit button[type=submit]').click()`);
  await expect("must contain a full link");
});

// ---------- customer sees it ----------
await step("customer sees badge, new stage and progress", async () => {
  await clearCookies();
  await signIn(email, PASS1);
  await waitFor(`location.pathname === '/account'`, 20000);
  await expect("New update");
  await expect("Delivery in progress");
  await expect("500 of 2,500 delivered (20%)");
  await waitFor(`document.querySelector('nav[aria-label=Account]').textContent.includes('1 order has new updates')`);
});
await step("order page shows every change, then clears the badge", async () => {
  await go(`/account/orders/${code1}`);
  await expect("Order updated: quantity 2,000 → 2,500");
  await expect("Bonus 500 added for the wait.");
  await expect("Payment received");
  await expect("500 / 2,500");
  if (!(await ev(`[...document.querySelectorAll('ol span')].some(s => s.textContent.trim().toLowerCase() === 'new')`))) throw new Error("no New markers on timeline");
  await sleep(3500);
  await go("/account");
  if (await has("New update")) throw new Error("badge not cleared after viewing");
  if (await ev(`document.querySelector('nav[aria-label=Account]').textContent.includes('new updates')`)) throw new Error("nav count not cleared");
});

// ---------- security ----------
await step("another customer can't open this order", async () => {
  await clearCookies();
  await go("/signup");
  await type("#s-name", "Other Person"); await type("#s-email", other); await type("#s-pass", PASS1);
  await clickText("button", "Create account");
  await expect("Check your email", 20000);
  await go((await mailLink(other, "signup")).replace(/^https?:\/\/[^/]+/, ""));
  await waitFor(`location.pathname === '/account'`, 20000);
  await expect("No orders yet");
  await go(`/account/orders/${code1}`);
  if (await has("2,500")) throw new Error("other customer can see the order");
});
await step("customer can't reach the admin dashboard", async () => {
  await go("/admin/orders");
  await waitFor(`location.pathname === '/admin/login'`, 20000);
});
await step("sign-in ignores off-site redirects", async () => {
  await clearCookies();
  await signIn(email, PASS1, "?next=%2F%2Fevil.example");
  await waitFor(`location.pathname === '/account'`, 20000);
});

// ---------- password reset ----------
await step("forgot password → email → new password", async () => {
  await clearCookies();
  await go("/forgot-password");
  await type("#f-email", email);
  await clickText("button", "Send reset link");
  await expect("Check your email");
  await go((await mailLink(email, "recovery")).replace(/^https?:\/\/[^/]+/, ""));
  await waitFor(`location.pathname === '/account/reset-password'`, 20000);
  await type("#pw-new", PASS2); await type("#pw-confirm", "different");
  await clickText("button", "Save new password");
  await expect("don't match");
  await type("#pw-confirm", PASS2);
  await clickText("button", "Save new password");
  await waitFor(`location.pathname === '/account'`, 20000);
  await expect("Your new password is saved.");
});
await step("old password stops working, new one works", async () => {
  await clearCookies();
  await signIn(email, PASS1);
  await expect("Email or password is incorrect");
  await signIn(email, PASS2);
  await waitFor(`location.pathname === '/account'`, 20000);
});
await step("sign out", async () => {
  await clickText("button", "Sign out");
  await waitFor(`location.pathname === '/'`, 20000);
  await go("/account");
  await waitFor(`location.pathname === '/login'`);
});

console.log(results.join("\n"));
console.log("ORDERS", code1, code2);
console.log("CONSOLE ERRORS", consoleErrors.length ? consoleErrors.slice(0, 10) : "none");
ws.close(); chrome.kill();
