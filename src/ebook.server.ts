import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

// Server only. Access to the guide is proven by a signed HttpOnly cookie issued when
// the Chargily checkout is created, then re-verified against Chargily on every read.
// Return URL parameters are never trusted on their own.

const PRICE = 2500;
const CURRENCY = "dzd";
const RECEIPT_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_PDF_BYTES = 30 * 1024 * 1024;
const ORDER_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const CHECKOUT_ID_PATTERN = /^[a-zA-Z0-9]{10,64}$/;

type Lang = "fr" | "ar";
type Mode = "test" | "live";
type Config = { key: string; mode: Mode };

const baseHeaders = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};

function reply(status: number, body: Record<string, unknown>, cookie?: string) {
  const headers: Record<string, string> = { ...baseHeaders };
  if (cookie) headers["Set-Cookie"] = cookie;
  return Response.json(body, { status, headers });
}

function readConfig(): Config | null {
  const key = process.env["CHARGILY_SECRET_KEY"]?.trim() ?? "";
  const mode: Mode | null = key.startsWith("test_sk_")
    ? "test"
    : key.startsWith("live_sk_")
      ? "live"
      : null;
  return mode ? { key, mode } : null;
}

function apiBase(mode: Mode) {
  return mode === "live"
    ? "https://pay.chargily.net/api/v2"
    : "https://pay.chargily.net/test/api/v2";
}

function signatureKey(secretKey: string) {
  return createHmac("sha256", secretKey)
    .update("wingoflow-receipt-key-v1")
    .digest("hex");
}

function sign(secretKey: string, payload: string) {
  return createHmac("sha256", signatureKey(secretKey))
    .update("wingoflow-receipt:" + payload)
    .digest("hex");
}

function firstHeader(request: Request, name: string) {
  return (
    (request.headers.get(name) ?? "").split(",")[0]?.trim().toLowerCase() ?? ""
  );
}

function isLocalHost(host: string) {
  const hostname = host.startsWith("[")
    ? host.slice(0, host.indexOf("]") + 1)
    : (host.split(":")[0] ?? "");
  return (
    hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]"
  );
}

function allowedOrigin(proto: string, host: string) {
  if (!host) return null;
  if (proto !== "https" && !(proto === "http" && isLocalHost(host)))
    return null;
  const origin = proto + "://" + host;
  try {
    const parsed = new URL(origin);
    return parsed.origin === origin && parsed.host === host ? origin : null;
  } catch {
    return null;
  }
}

// The origin the visitor's browser is on. The workspace preview proxy terminates
// TLS and forwards to the local dev server, so the request URL keeps the local
// http origin while the browser sends the public https origin. In that case the
// browser's own Origin header is trusted only when Sec-Fetch-Site already proves
// the request is same-origin; cross-site calls stay rejected.
function siteOrigin(request: Request, url: URL) {
  const browserOrigin = firstHeader(request, "origin");
  const forwardedHost = firstHeader(request, "x-forwarded-host");
  const forwardedProto = firstHeader(request, "x-forwarded-proto");
  const fetchSite = firstHeader(request, "sec-fetch-site");

  const candidates = new Set<string>();
  const direct = allowedOrigin(url.protocol.slice(0, -1), url.host);
  if (direct) candidates.add(direct);
  if (forwardedHost) {
    const forwarded = allowedOrigin(forwardedProto || "https", forwardedHost);
    if (forwarded) candidates.add(forwarded);
  }

  // Preview proxies may forward the public host under any combination of
  // headers (or none). When the request landed on a local/plain-http server,
  // same-origin evidence from the browser is the reliable signal.
  const behindProxy = direct === null || isLocalHost(url.host);
  if (
    behindProxy &&
    browserOrigin &&
    (fetchSite === "same-origin" || fetchSite === "none")
  ) {
    try {
      const parsed = new URL(browserOrigin);
      const fallback = allowedOrigin(parsed.protocol.slice(0, -1), parsed.host);
      if (fallback === parsed.origin) candidates.add(fallback);
    } catch {
      // Malformed Origin header: fall through to the 403 below.
    }
  }

  return candidates.has(browserOrigin) ? browserOrigin : null;
}

const DRIVE_FILE_ID = /^[a-zA-Z0-9_-]{10,128}$/;
const DRIVE_PATH = /^\/file\/d\/([a-zA-Z0-9_-]{10,128})(?:\/|$)/;

// Google Drive share links point at an HTML viewer; the guide is fetched
// server-side, so resolve them to Drive's direct-download URL.
function driveDownloadId(parsed: URL): string | null {
  if (parsed.hostname !== "drive.google.com") return null;
  const id =
    parsed.pathname.match(DRIVE_PATH)?.[1] ??
    (parsed.pathname === "/open" ? parsed.searchParams.get("id") : null);
  return id && DRIVE_FILE_ID.test(id) ? id : null;
}

function ebookUrl(lang: Lang): URL | null {
  const raw = (
    lang === "ar" ? process.env["EBOOK_AR_URL"] : process.env["EBOOK_FR_URL"]
  )?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return null;
    const driveId = driveDownloadId(parsed);
    return driveId
      ? new URL("https://drive.google.com/uc?export=download&id=" + driveId)
      : parsed;
  } catch {
    return null;
  }
}

type Send = typeof fetch;
type ChargilyCustomer = { id?: string };
type ChargilyCheckout = {
  id?: string;
  amount?: number;
  currency?: string;
  livemode?: boolean;
  status?: string;
  checkout_url?: string;
};

async function chargily<T>(
  cfg: Config,
  path: string,
  method: "GET" | "POST",
  send: Send,
  body?: unknown,
): Promise<T> {
  const init: RequestInit = {
    method,
    redirect: "error",
    signal: AbortSignal.timeout(15000),
    headers: {
      Authorization: "Bearer " + cfg.key,
      Accept: "application/json",
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
  };
  if (body !== undefined) init.body = JSON.stringify(body);
  const res = await send(apiBase(cfg.mode) + path, init);
  if (!res.ok) {
    console.error("[ebook] Chargily responded", res.status, method, path);
    throw new Error("Chargily request failed");
  }
  return (await res.json()) as T;
}

function readReceipt(request: Request, order: string, cfg: Config) {
  const prefix = "wf_" + order + "=";
  const raw =
    request.headers
      .get("cookie")
      ?.split(/;\s*/)
      .find((entry) => entry.startsWith(prefix))
      ?.slice(prefix.length) ?? "";
  const parts = raw.split(".");
  if (parts.length !== 6) return null;
  const [ref, mode, checkoutId, lang, expiry, sig] = parts;
  if (!ref || !mode || !checkoutId || !lang || !expiry || !sig) return null;
  if (ref !== order || mode !== cfg.mode) return null;
  if (lang !== "fr" && lang !== "ar") return null;
  if (!CHECKOUT_ID_PATTERN.test(checkoutId)) return null;
  if (!/^[0-9a-f]{64}$/.test(sig)) return null;
  if (!(Number(expiry) > Date.now())) return null;
  const expected = sign(
    cfg.key,
    [ref, mode, checkoutId, lang, expiry].join("."),
  );
  if (!timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  return { checkoutId, lang: lang as Lang };
}

type CheckoutInput = {
  name?: unknown;
  email?: unknown;
  phone?: unknown;
  lang?: unknown;
};

async function createCheckout(
  request: Request,
  cfg: Config,
  url: URL,
  send: Send,
) {
  const origin = siteOrigin(request, url);
  if (
    !origin ||
    request.headers.get("origin") !== origin ||
    !(request.headers.get("content-type") ?? "")
      .toLowerCase()
      .startsWith("application/json")
  ) {
    console.warn(
      "[ebook] checkout rejected",
      JSON.stringify({
        url: url.href,
        origin: request.headers.get("origin"),
        host: request.headers.get("host"),
        forwardedHost: request.headers.get("x-forwarded-host"),
        forwardedProto: request.headers.get("x-forwarded-proto"),
        fetchSite: request.headers.get("sec-fetch-site"),
        contentType: request.headers.get("content-type"),
      }),
    );
    return reply(403, { state: "invalid" });
  }

  const body = (await request.json().catch(() => null)) as CheckoutInput | null;
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  const phone = typeof body?.phone === "string" ? body.phone.trim() : "";
  const lang = body?.lang;
  const phoneDigits = phone.replace(/[\s().-]/g, "");

  if (name.length < 2 || name.length > 120)
    return reply(400, { state: "invalid", field: "name" });
  if (email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return reply(400, { state: "invalid", field: "email" });
  }
  if (!/^\+?[0-9]{9,15}$/.test(phoneDigits))
    return reply(400, { state: "invalid", field: "phone" });
  if (lang !== "fr" && lang !== "ar")
    return reply(400, { state: "invalid", field: "lang" });

  const order = randomUUID();
  const back = origin + "/achat?order=" + order;

  let customerId: string | undefined;
  try {
    const customer = await chargily<ChargilyCustomer>(
      cfg,
      "/customers",
      "POST",
      send,
      {
        name,
        email,
        phone: phoneDigits,
      },
    );
    if (
      typeof customer.id === "string" &&
      CHECKOUT_ID_PATTERN.test(customer.id)
    ) {
      customerId = customer.id;
    }
  } catch {
    // The buyer can still pay if Chargily refuses the customer record.
  }

  const checkout = await chargily<ChargilyCheckout>(
    cfg,
    "/checkouts",
    "POST",
    send,
    {
      amount: PRICE,
      currency: CURRENCY,
      success_url: back,
      failure_url: back + "&result=failed",
      locale: lang,
      description: "Guide WingoFlow - PDF " + lang.toUpperCase(),
      ...(customerId ? { customer_id: customerId } : {}),
    },
  );

  const checkoutId = typeof checkout.id === "string" ? checkout.id : "";
  const payUrl =
    typeof checkout.checkout_url === "string" ? checkout.checkout_url : "";
  if (
    !CHECKOUT_ID_PATTERN.test(checkoutId) ||
    Number(checkout.amount) !== PRICE ||
    String(checkout.currency ?? "").toLowerCase() !== CURRENCY ||
    Boolean(checkout.livemode) !== (cfg.mode === "live") ||
    !payUrl
  ) {
    throw new Error("Unexpected checkout response");
  }

  const destination = new URL(payUrl);
  const allowedHost =
    destination.protocol === "https:" &&
    (destination.hostname === "pay.chargily.dz" ||
      destination.hostname === "pay.chargily.net");
  if (
    !allowedHost ||
    (cfg.mode === "test" && !destination.pathname.startsWith("/test/"))
  ) {
    throw new Error("Unexpected checkout destination");
  }

  const expiry = Date.now() + RECEIPT_LIFETIME_MS;
  const payload = [order, cfg.mode, checkoutId, lang, expiry].join(".");
  const receipt = payload + "." + sign(cfg.key, payload);
  const cookie =
    "wf_" +
    order +
    "=" +
    receipt +
    "; Path=/api/ebook; HttpOnly; SameSite=Lax; Max-Age=" +
    RECEIPT_LIFETIME_MS / 1000 +
    (origin.startsWith("https://") ? "; Secure" : "");

  return reply(200, { state: "redirect", url: destination.href }, cookie);
}

type OrderLookup = {
  status: number;
  body: Record<string, unknown>;
  lang?: Lang;
  paidLive?: boolean;
};

async function lookupOrder(
  request: Request,
  cfg: Config,
  url: URL,
  send: Send,
): Promise<OrderLookup> {
  const order = url.searchParams.get("order") ?? "";
  if (!ORDER_PATTERN.test(order))
    return { status: 400, body: { state: "invalid" } };

  const receipt = readReceipt(request, order, cfg);
  if (!receipt) return { status: 403, body: { state: "expired" } };

  const checkout = await chargily<ChargilyCheckout>(
    cfg,
    "/checkouts/" + receipt.checkoutId,
    "GET",
    send,
  );
  if (
    String(checkout.id ?? "") !== receipt.checkoutId ||
    Number(checkout.amount) !== PRICE ||
    String(checkout.currency ?? "").toLowerCase() !== CURRENCY ||
    Boolean(checkout.livemode) !== (cfg.mode === "live")
  ) {
    return { status: 403, body: { state: "invalid" } };
  }

  const status = String(checkout.status ?? "");
  if (status === "paid") {
    if (cfg.mode !== "live") {
      return {
        status: 200,
        body: { state: "test", lang: receipt.lang },
        lang: receipt.lang,
      };
    }
    if (!ebookUrl(receipt.lang)) {
      return {
        status: 200,
        body: { state: "missing", lang: receipt.lang },
        lang: receipt.lang,
      };
    }
    return {
      status: 200,
      body: { state: "paid", lang: receipt.lang },
      lang: receipt.lang,
      paidLive: true,
    };
  }
  if (status === "failed" || status === "canceled" || status === "expired") {
    return {
      status: 409,
      body: { state: "failed", lang: receipt.lang },
      lang: receipt.lang,
    };
  }
  return {
    status: 409,
    body: { state: "pending", lang: receipt.lang },
    lang: receipt.lang,
  };
}

// A buyer whose PDF cannot be fetched goes back to the paid screen with the
// WhatsApp hand-off instead of landing on a raw error response.
function guideFallback(order: string) {
  return new Response(null, {
    status: 303,
    headers: {
      ...baseHeaders,
      Location: "/achat?order=" + encodeURIComponent(order) + "&result=nopdf",
    },
  });
}

async function downloadPdf(lang: Lang, send: Send) {
  const source = ebookUrl(lang);
  if (!source) return reply(503, { state: "missing" });

  const res = await send(source, {
    redirect: "follow",
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok || !res.body || new URL(res.url).protocol !== "https:") {
    throw new Error("Guide file unavailable");
  }
  const type = (res.headers?.get("content-type") ?? "")
    .split(";")[0]
    ?.trim()
    .toLowerCase();
  if (type !== "application/pdf") throw new Error("Guide file is not a PDF");

  const bytes = new Uint8Array(await res.arrayBuffer());
  const isPdf =
    bytes.byteLength >= 5 &&
    bytes.byteLength <= MAX_PDF_BYTES &&
    String.fromCharCode(...bytes.subarray(0, 5)) === "%PDF-";
  if (!isPdf) throw new Error("Invalid PDF file");

  return new Response(new Blob([bytes], { type: "application/pdf" }), {
    headers: {
      ...baseHeaders,
      "Content-Type": "application/pdf",
      "Content-Length": String(bytes.byteLength),
      "Content-Disposition":
        'attachment; filename="WingoFlow-' + lang.toUpperCase() + '.pdf"',
    },
  });
}

export async function ebookRequest(request: Request, send: Send = fetch) {
  const cfg = readConfig();
  if (!cfg) return reply(503, { state: "unavailable" });

  const url = new URL(request.url);
  try {
    if (url.pathname === "/api/ebook/checkout") {
      if (request.method !== "POST") return reply(405, { state: "method" });
      return await createCheckout(request, cfg, url, send);
    }
    if (
      url.pathname !== "/api/ebook/status" &&
      url.pathname !== "/api/ebook/download"
    ) {
      return reply(404, { state: "not_found" });
    }
    if (request.method !== "GET") return reply(405, { state: "method" });

    const result = await lookupOrder(request, cfg, url, send);
    if (url.pathname === "/api/ebook/download") {
      const order = url.searchParams.get("order") ?? "";
      if (result.body["state"] === "missing") return guideFallback(order);
      if (result.paidLive && result.lang) {
        try {
          return await downloadPdf(result.lang, send);
        } catch (error) {
          console.error(
            "[ebook] guide delivery failed:",
            error instanceof Error ? error.message : error,
          );
          return guideFallback(order);
        }
      }
    }
    return reply(result.status, result.body);
  } catch (error) {
    console.error(
      "[ebook] request failed:",
      error instanceof Error ? error.message : error,
    );
    return reply(503, { state: "unavailable" });
  }
}
