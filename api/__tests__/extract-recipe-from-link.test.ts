import { afterEach, expect, it, vi } from "vitest";
import handler from "../extract-recipe-from-link";

const call = async (url: string) => {
  let out = { status: 0, body: {} as Record<string, unknown> };
  await handler({ method: "POST", body: { url } }, { status: (status) => ({ json: (body) => { out = { status, body: body as Record<string, unknown> }; } }) });
  return out;
};
afterEach(() => vi.unstubAllGlobals());

it("suit une redirection interne à Instagram", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", vi.fn()
    .mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: "/p/abc/" } }))
    .mockResolvedValueOnce(new Response('<meta property="og:description" content="Tarte">')));
  expect(await call("https://instagram.com/x")).toMatchObject({ status: 200, body: { caption: "Tarte" } });
});

it("refuse de suivre une redirection vers un autre site", async () => {
  const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 302, headers: { location: "http://169.254.169.254/" } }));
  vi.stubGlobal("fetch", fetchMock);
  expect((await call("https://l.instagram.com/?u=x")).status).toBe(422);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
