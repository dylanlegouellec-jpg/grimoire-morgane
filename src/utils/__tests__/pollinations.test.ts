import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { downloadPollinationsImage } from "../pollinations";

const URL_IA = "https://image.pollinations.ai/prompt/tarte";
const image = () => new Response("x", { status: 200, headers: { "content-type": "image/jpeg" } });
// La bannière « Free limit reached » : une vraie image, mais en 402.
const banner = () => new Response("pub", { status: 402, headers: { "content-type": "image/jpeg", "retry-after": "42" } });

describe("downloadPollinationsImage", () => {
  const fetchMock = vi.fn();
  beforeEach(() => { vi.useFakeTimers(); fetchMock.mockReset(); vi.stubGlobal("fetch", fetchMock); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it("limite atteinte : attend le délai demandé puis rend la vraie image", async () => {
    fetchMock.mockResolvedValueOnce(banner()).mockResolvedValueOnce(image());
    const onWait = vi.fn();
    const result = downloadPollinationsImage(URL_IA, { onWait });
    await vi.advanceTimersByTimeAsync(41_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(3000);
    expect((await result).type).toBe("image/jpeg");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(onWait).toHaveBeenLastCalledWith(0, 2);
  });

  it("limite persistante : échoue, sans jamais rendre la bannière", async () => {
    fetchMock.mockImplementation(async () => banner());
    const result = expect(downloadPollinationsImage(URL_IA)).rejects.toThrow("limite");
    await vi.advanceTimersByTimeAsync(300_000);
    await result;
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it("panne passagère (503) : réessaie", async () => {
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 503 })).mockResolvedValueOnce(image());
    const result = downloadPollinationsImage(URL_IA);
    await vi.advanceTimersByTimeAsync(15_000);
    expect((await result).type).toBe("image/jpeg");
  });

  it("s'arrête dès l'abandon", async () => {
    fetchMock.mockImplementation(async () => banner());
    const controller = new AbortController();
    const result = expect(downloadPollinationsImage(URL_IA, { signal: controller.signal })).rejects.toBeDefined();
    await vi.advanceTimersByTimeAsync(2000);
    controller.abort();
    await result;
    await vi.advanceTimersByTimeAsync(100_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
