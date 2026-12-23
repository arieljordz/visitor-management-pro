import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { listenForInstallPrompt } from "@/lib/installPrompt";
import { useInstallApp } from "./useInstallApp";

const toastInfo = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast: { info: toastInfo } }));

const offerInstall = () => {
  const event = Object.assign(new Event("beforeinstallprompt"), { prompt: vi.fn().mockResolvedValue(undefined) });
  act(() => void window.dispatchEvent(event));
  return event;
};

describe("useInstallApp", () => {
  beforeAll(listenForInstallPrompt);
  afterEach(() => {
    act(() => void window.dispatchEvent(new Event("appinstalled")));
    vi.restoreAllMocks();
    toastInfo.mockClear();
  });

  it("is hidden until the browser offers installation, then opens its dialog once", () => {
    const { result } = renderHook(() => useInstallApp());
    expect(result.current.canInstall).toBe(false);

    const event = offerInstall();
    expect(result.current.canInstall).toBe(true);

    act(() => result.current.install());
    expect(event.prompt).toHaveBeenCalledTimes(1);
    expect(result.current.canInstall).toBe(false);
  });

  it("is hidden after the app is installed", () => {
    const { result } = renderHook(() => useInstallApp());
    offerInstall();
    act(() => void window.dispatchEvent(new Event("appinstalled")));
    expect(result.current.canInstall).toBe(false);
  });

  it("explains the Share menu on iPhones, which never offer installation", () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)");
    const { result } = renderHook(() => useInstallApp());
    expect(result.current.canInstall).toBe(true);
    act(() => result.current.install());
    expect(toastInfo).toHaveBeenCalledWith(
      "Install VMS Pro",
      expect.objectContaining({ description: expect.stringContaining("Add to Home Screen") }),
    );
  });
});
