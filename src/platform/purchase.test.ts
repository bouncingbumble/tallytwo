/** The purchase ports: the shell's requests and replies, and which port a platform gets. */
import { expect, test } from "vitest";
import type { Bridge } from "./bridge";
import type { PurchaseReply, RequestType } from "./bridgeProtocol";
import { purchasePortFor, shellPurchase } from "./purchase";

function fakeHost(reply: (type: RequestType) => Omit<PurchaseReply, "id"> | "silent"): Pick<Bridge, "host" | "request"> & { sent: { type: RequestType; payload: unknown }[] } {
  const sent: { type: RequestType; payload: unknown }[] = [];
  return {
    host: "ios",
    sent,
    request: (type, payload) => {
      sent.push({ type, payload });
      const r = reply(type);
      return (r === "silent" ? Promise.reject(new Error("timed out")) : Promise.resolve({ id: 1, ...r })) as never;
    },
  };
}

test("shellPurchase: each call is a purchase:* request for the product, answered by the host", async () => {
  const host = fakeHost((t) => (t === "purchase:product" ? { owned: false, price: "£1.99" } : t === "purchase:buy" ? { owned: true, result: "purchased" } : { owned: true }));
  const port = shellPurchase(host);
  expect(port.kind).toBe("appstore");
  expect(await port.price()).toBe("£1.99");
  expect(await port.buy()).toEqual({ result: "purchased", owned: true });
  expect(await port.restore()).toBe(true);
  expect(await port.owned()).toBe(true);
  expect(host.sent.map((s) => s.type)).toEqual(["purchase:product", "purchase:buy", "purchase:restore", "purchase:status"]);
  expect(host.sent.every((s) => (s.payload as { productId: string }).productId === "tallytwo.fullgame")).toBe(true);
});

test("shellPurchase: a silent host at launch is 'cannot say', not 'not owned'", async () => {
  expect(await shellPurchase(fakeHost(() => "silent")).owned()).toBeNull();
});

test("purchasePortFor: the store in the iPhone or Android shell, the test store in development or with ?purchases=test, else none", () => {
  const ios = fakeHost(() => ({ owned: false }));
  expect(purchasePortFor(ios, false, "").kind).toBe("appstore");
  expect(purchasePortFor({ host: "android", request: ios.request }, true, "").kind).toBe("appstore");
  const web = { host: null, request: ios.request };
  expect(purchasePortFor(web, true, "").kind).toBe("test");
  expect(purchasePortFor(web, false, "?purchases=test").kind).toBe("test");
  expect(purchasePortFor(web, false, "").kind).toBe("none");
});
