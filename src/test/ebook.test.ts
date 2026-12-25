// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { ebookRequest } from "@/ebook.server";

const ORIGIN = "https://wingoflow.test";
const CHECKOUT_ID = "01HZXCHECKOUT000000000001";
const CUSTOMER_ID = "01HZXCUSTOMER0000000000001";
const TEST_KEY = "test_sk_unitTestsOnly0000000000000000000001";
const LIVE_KEY = "live_sk_unitTestsOnly0000000000000000000001";
const PDF_BODY = "%PDF-1.7\nfake pdf for tests\n";

const originalEnv = { ...process.env };

function provider(
  overrides: { status?: string; livemode?: boolean; amount?: number } = {},
) {
  const state = {
    status: overrides.status ?? "pending",
    livemode: overrides.livemode ?? false,
    amount: overrides.amount ?? 2500,
    pdfUrl: "https://files.wingoflow.test/guide-fr.pdf",
    checkoutRequest: null as Record<string, unknown> | null,
    customerRequest: null as Record<string, unknown> | null,
  };
  const calls: string[] = [];

  const send = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.href
          : input.url;
    calls.push((init?.method ?? "GET") + " " + url);

    if (url === state.pdfUrl) {
      const isPdf = url.endsWith(".pdf") || url.includes("export=download");
      const response = new Response(
        isPdf ? PDF_BODY : "<html>landing page</html>",
        {
          status: 200,
          headers: { "content-type": isPdf ? "application/pdf" : "text/html" },
        },
      );
      Object.defineProperty(response, "url", { value: url });
      return response;
    }
    if (url.endsWith("/customers")) {
      state.customerRequest = JSON.parse(String(init?.body));
      return Response.json({
        id: CUSTOMER_ID,
        entity: "customer",
        livemode: state.livemode,
      });
    }
    if (url.endsWith("/checkouts")) {
      state.checkoutRequest = JSON.parse(String(init?.body));
      return Response.json({
        id: CHECKOUT_ID,
        entity: "checkout",
        livemode: state.livemode,
        amount: state.amount,
        currency: "dzd",
        status: "pending",
        checkout_url:
          "https://pay.chargily.dz" +
          (state.livemode ? "" : "/test") +
          "/checkouts/" +
          CHECKOUT_ID +
          "/pay",
      });
    }
    if (url.endsWith("/checkouts/" + CHECKOUT_ID)) {
      return Response.json({
        id: CHECKOUT_ID,
        livemode: state.livemode,
        amount: state.amount,
        currency: "dzd",
        status: state.status,
      });
    }
    throw new Error("Unexpected provider call: " + url);
  }) as typeof fetch;

  return { state, calls, send };
}

async function checkout(
  send: typeof fetch,
  fields: Record<string, string> = {},
  origin = ORIGIN,
) {
  const response = await ebookRequest(
    new Request(ORIGIN + "/api/ebook/checkout", {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Amine Test",
        email: "amine@example.com",
        phone: "0555 12 34 56",
        lang: "fr",
        ...fields,
      }),
    }),
    send,
  );
  const body = (await response.json()) as Record<string, string>;
  const setCookie = response.headers.get("set-cookie") ?? "";
  const cookie = setCookie.split(";")[0] ?? "";
  const order = cookie.startsWith("wf_")
    ? cookie.slice(3, cookie.indexOf("="))
    : "";
  return { response, body, setCookie, cookie, order };
}

function orderRequest(path: string, order: string, cookie?: string) {
  return new Request(
    ORIGIN + "/api/ebook/" + path + "?order=" + encodeURIComponent(order),
    {
      headers: cookie ? { Cookie: cookie } : {},
    },
  );
}

beforeEach(() => {
  delete process.env["EBOOK_FR_URL"];
  delete process.env["EBOOK_AR_URL"];
  process.env["CHARGILY_SECRET_KEY"] = TEST_KEY;
});

afterEach(() => {
  for (const key of Object.keys(process.env)) {
    if (!(key in originalEnv)) delete process.env[key];
  }
  for (const [key, value] of Object.entries(originalEnv)) {
    if (process.env[key] !== value) process.env[key] = value;
  }
});

describe("ebook checkout", () => {
  it("creates a Chargily checkout and returns its payment page with a signed receipt cookie", async () => {
    const p = provider();
    const result = await checkout(p.send);

    expect(result.response.status).toBe(200);
    expect(result.body["state"]).toBe("redirect");
    expect(result.body["url"]).toBe(
      "https://pay.chargily.dz/test/checkouts/" + CHECKOUT_ID + "/pay",
    );
    expect(result.setCookie).toContain("HttpOnly");
    expect(result.setCookie).toContain("SameSite=Lax");
    expect(result.setCookie).toContain("Path=/api/ebook");
    expect(result.setCookie).toContain("Secure");
    expect(result.order).toMatch(/^[0-9a-f-]{36}$/);

    expect(p.state.customerRequest).toMatchObject({
      name: "Amine Test",
      email: "amine@example.com",
      phone: "0555123456",
    });
    expect(p.state.checkoutRequest).toMatchObject({
      amount: 2500,
      currency: "dzd",
      locale: "fr",
      customer_id: CUSTOMER_ID,
      success_url: ORIGIN + "/achat?order=" + result.order,
      failure_url: ORIGIN + "/achat?order=" + result.order + "&result=failed",
    });
    expect(p.calls[0]).toMatch(
      /^POST https:\/\/pay\.chargily\.net\/test\/api\/v2\//,
    );
  });

  it("rejects invalid buyer details and cross-origin calls without contacting Chargily", async () => {
    const p = provider();

    expect(
      (await checkout(p.send, { email: "not-an-email" })).response.status,
    ).toBe(400);
    expect((await checkout(p.send, { phone: "123" })).response.status).toBe(
      400,
    );
    expect((await checkout(p.send, { name: "A" })).response.status).toBe(400);
    expect((await checkout(p.send, { lang: "en" })).response.status).toBe(400);
    expect(
      (await checkout(p.send, {}, "https://evil.example")).response.status,
    ).toBe(403);
    expect(p.calls).toHaveLength(0);
  });

  it("accepts the public https origin behind a TLS-terminating preview proxy", async () => {
    const preview = "https://workspace-preview.v0.build";
    const post = (
      headers: Record<string, string>,
      url = "http://localhost:8080",
    ) =>
      ebookRequest(
        new Request(url + "/api/ebook/checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...headers },
          body: JSON.stringify({
            name: "Amine Test",
            email: "amine@example.com",
            phone: "0799 73 99 69",
            lang: "fr",
          }),
        }),
        provider().send,
      );

    const sameOrigin = await post({
      Origin: preview,
      "Sec-Fetch-Site": "same-origin",
    });
    expect(sameOrigin.status).toBe(200);
    const body = (await sameOrigin.json()) as Record<string, string>;
    expect(body["state"]).toBe("redirect");
    expect(sameOrigin.headers.get("set-cookie")).toContain("Secure");

    const forwarded = await post(
      {
        Origin: preview,
        "X-Forwarded-Host": "workspace-preview.v0.build",
        "X-Forwarded-Proto": "https",
      },
      "http://127.0.0.1:8080",
    );
    expect(forwarded.status).toBe(200);

    const proxiedPlainHttp = await post({
      Origin: preview,
      "Sec-Fetch-Site": "same-origin",
      "X-Forwarded-Host": "workspace-preview.v0.build",
      "X-Forwarded-Proto": "http",
    });
    expect(proxiedPlainHttp.status).toBe(200);

    const crossSite = await post({
      Origin: "https://evil.example",
      "Sec-Fetch-Site": "cross-site",
    });
    expect(crossSite.status).toBe(403);

    const plainHttp = await post(
      { Origin: "http://example.test" },
      "http://example.test",
    );
    expect(plainHttp.status).toBe(403);
  });

  it("stays unavailable when the secret key is missing or is not a Chargily secret key", async () => {
    const p = provider();
    delete process.env["CHARGILY_SECRET_KEY"];
    expect((await checkout(p.send)).response.status).toBe(503);

    process.env["CHARGILY_SECRET_KEY"] = "sk_notAPrefixedKey";
    expect((await checkout(p.send)).response.status).toBe(503);
    expect(p.calls).toHaveLength(0);
  });
});

describe("ebook order verification", () => {
  it("keeps the order pending, then reports the confirmed test payment", async () => {
    const p = provider();
    const { order, cookie } = await checkout(p.send);

    const pending = await ebookRequest(
      orderRequest("status", order, cookie),
      p.send,
    );
    expect(pending.status).toBe(409);
    expect(await pending.json()).toMatchObject({
      state: "pending",
      lang: "fr",
    });

    p.state.status = "paid";
    const paid = await ebookRequest(
      orderRequest("status", order, cookie),
      p.send,
    );
    expect(paid.status).toBe(200);
    expect(await paid.json()).toMatchObject({ state: "test", lang: "fr" });

    const download = await ebookRequest(
      orderRequest("download", order, cookie),
      p.send,
    );
    expect(download.headers.get("content-type")).toContain("application/json");
    expect(await download.json()).toMatchObject({ state: "test" });
  });

  it("reports a failed or canceled payment", async () => {
    const p = provider();
    const { order, cookie } = await checkout(p.send);
    for (const status of ["failed", "canceled", "expired"]) {
      p.state.status = status;
      const res = await ebookRequest(
        orderRequest("status", order, cookie),
        p.send,
      );
      expect(res.status).toBe(409);
      expect(await res.json()).toMatchObject({ state: "failed" });
    }
    p.state.status = "paid";
  });

  it("refuses reads without a valid receipt for that exact order", async () => {
    const p = provider();
    const first = await checkout(p.send);
    p.state.status = "paid";

    const noCookie = await ebookRequest(
      orderRequest("status", first.order),
      p.send,
    );
    expect(noCookie.status).toBe(403);

    const tampered =
      first.cookie.slice(0, -1) + (first.cookie.endsWith("a") ? "b" : "a");
    const badSignature = await ebookRequest(
      orderRequest("status", first.order, tampered),
      p.send,
    );
    expect(badSignature.status).toBe(403);

    const otherOrder = "11111111-1111-4111-8111-111111111111";
    const swapped = await ebookRequest(
      orderRequest("download", otherOrder, first.cookie),
      p.send,
    );
    expect(swapped.status).toBe(403);

    const malformed = await ebookRequest(
      orderRequest("status", "abc", first.cookie),
      p.send,
    );
    expect(malformed.status).toBe(400);
  });

  it("rejects a checkout whose amount or mode does not match what was charged", async () => {
    const p = provider();
    const { order, cookie } = await checkout(p.send);
    p.state.status = "paid";

    p.state.amount = 100;
    const wrongAmount = await ebookRequest(
      orderRequest("status", order, cookie),
      p.send,
    );
    expect(wrongAmount.status).toBe(403);
    expect(await wrongAmount.json()).toMatchObject({ state: "invalid" });

    p.state.amount = 2500;
    p.state.livemode = true;
    const wrongMode = await ebookRequest(
      orderRequest("status", order, cookie),
      p.send,
    );
    expect(wrongMode.status).toBe(403);

    const download = await ebookRequest(
      orderRequest("download", order, cookie),
      p.send,
    );
    expect(download.status).toBe(403);
    expect(download.headers.get("content-type")).toContain("application/json");
  });
});

describe("ebook PDF delivery in live mode", () => {
  beforeEach(() => {
    process.env["CHARGILY_SECRET_KEY"] = LIVE_KEY;
  });

  it("delivers the PDF only after Chargily confirms a paid live checkout", async () => {
    const p = provider({ livemode: true });
    process.env["EBOOK_FR_URL"] = p.state.pdfUrl;
    const { body, order, cookie } = await checkout(p.send);
    expect(body["url"]).toBe(
      "https://pay.chargily.dz/checkouts/" + CHECKOUT_ID + "/pay",
    );

    const pending = await ebookRequest(
      orderRequest("download", order, cookie),
      p.send,
    );
    expect(pending.status).toBe(409);
    expect(pending.headers.get("content-type")).toContain("application/json");

    p.state.status = "paid";
    const status = await ebookRequest(
      orderRequest("status", order, cookie),
      p.send,
    );
    expect(status.status).toBe(200);
    expect(await status.json()).toMatchObject({ state: "paid", lang: "fr" });

    const download = await ebookRequest(
      orderRequest("download", order, cookie),
      p.send,
    );
    expect(download.status).toBe(200);
    expect(download.headers.get("content-type")).toBe("application/pdf");
    expect(download.headers.get("content-disposition")).toContain(
      "WingoFlow-FR.pdf",
    );
    expect(download.headers.get("cache-control")).toContain("no-store");
    expect(await download.text()).toBe(PDF_BODY);
  });

  it("reports a paid order as missing when its PDF link is not configured", async () => {
    const p = provider({ livemode: true });
    const { order, cookie } = await checkout(p.send);
    p.state.status = "paid";

    const status = await ebookRequest(
      orderRequest("status", order, cookie),
      p.send,
    );
    expect(status.status).toBe(200);
    expect(await status.json()).toMatchObject({ state: "missing" });

    const download = await ebookRequest(
      orderRequest("download", order, cookie),
      p.send,
    );
    expect(download.status).toBe(303);
    expect(download.headers.get("location")).toBe(
      "/achat?order=" + order + "&result=nopdf",
    );
  });

  it("downloads a Google Drive share link as a direct file", async () => {
    const p = provider({ livemode: true });
    const fileId = "1AbCdEfGhIjKlMnOpQrStUvWxYz012345";
    const direct =
      "https://drive.google.com/uc?export=download&id=" + fileId;
    p.state.pdfUrl = direct;
    process.env["EBOOK_FR_URL"] =
      "https://drive.google.com/file/d/" + fileId + "/view?usp=sharing";
    const { order, cookie } = await checkout(p.send);
    p.state.status = "paid";

    const download = await ebookRequest(
      orderRequest("download", order, cookie),
      p.send,
    );
    expect(download.status).toBe(200);
    expect(download.headers.get("content-type")).toBe("application/pdf");
    expect(p.calls).toContain("GET " + direct);
  });

  it("refuses to deliver a file that is not a PDF", async () => {
    const p = provider({ livemode: true });
    process.env["EBOOK_FR_URL"] = "https://files.wingoflow.test/landing-page";
    p.state.pdfUrl = "https://files.wingoflow.test/landing-page";
    const { order, cookie } = await checkout(p.send);
    p.state.status = "paid";

    const download = await ebookRequest(
      orderRequest("download", order, cookie),
      p.send,
    );
    expect(download.status).toBe(303);
    expect(download.headers.get("location")).toBe(
      "/achat?order=" + order + "&result=nopdf",
    );
  });
});
