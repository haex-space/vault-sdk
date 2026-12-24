/**
 * @vitest-environment happy-dom
 */
import { beforeAll, describe, expect, it } from "vitest";
import { installCookiePolyfill } from "../cookies";
import { installLocalStoragePolyfill } from "../localStorage";

const blocked = {
  configurable: true,
  get(): never {
    throw new Error("blocked");
  },
};

beforeAll(() => {
  Object.defineProperty(window, "localStorage", blocked);
  Object.defineProperty(globalThis, "localStorage", blocked);
  Object.defineProperty(document, "cookie", { ...blocked, set: () => undefined });
  installLocalStoragePolyfill();
  installCookiePolyfill();
});

describe("localStorage polyfill", () => {
  it("keeps an empty string apart from a missing key", () => {
    window.localStorage.setItem("empty", "");
    expect(window.localStorage.getItem("empty")).toBe("");
    expect(window.localStorage.getItem("missing")).toBeNull();
  });
});

describe("cookie polyfill", () => {
  it("keeps a value that contains equals signs", () => {
    document.cookie = "token=YWJj==; path=/";
    expect(document.cookie).toBe("token=YWJj==");
  });

  it("deletes a cookie with a max-age of zero or less", () => {
    document.cookie = "token=1; max-age=60";
    document.cookie = "token=1; max-age=-1";
    expect(document.cookie).toBe("");
  });
});
