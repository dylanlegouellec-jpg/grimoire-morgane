import { fireEvent, render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import HapticTap from "../HapticTap";

vi.mock("../../../utils/haptics", () => ({
  markNativeTick: vi.fn(),
  needsNativeSwitchHaptics: () => true,
  subscribeHapticSetting: () => () => undefined,
}));

it("n'est un interrupteur qu'au moment du clic, jamais pendant le toucher (sinon Safari bloque le défilement lent)", () => {
  const { container } = render(<HapticTap />);
  const input = container.querySelector("input")!;
  fireEvent.touchStart(input, { touches: [{ clientX: 0, clientY: 0 }] });
  fireEvent.touchMove(input, { touches: [{ clientX: 0, clientY: 4 }] });
  fireEvent.touchEnd(input);
  expect(input.hasAttribute("switch")).toBe(false);
  fireEvent.mouseDown(input);
  expect(input.hasAttribute("switch")).toBe(true);
});
