import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import RestoreCard from "./RestoreCard";
import { ApiError, requestFile } from "@/lib/api";
import backupService, { backupFileName, type BackupStatus } from "@/services/backup.service";

vi.mock("@/hooks/useSite", () => ({ useSite: () => ({ site: { id: "s1", timezone: "Asia/Manila" } }) }));

const idle: BackupStatus = { running: false, phase: null, done: 0, total: 0, last: null };
const ended = (ok: boolean, message = ""): BackupStatus => ({ ...idle, last: { id: "r1", ok, message, finishedAt: "" } });
const file = new File(["x"], "old.jsonl.gz");

beforeEach(() => {
  vi.spyOn(backupService, "check").mockResolvedValue({
    createdAt: "2027-01-01T02:30:00.000Z",
    tables: [{ name: "visits", now: 12, backup: 7 }],
  });
  vi.spyOn(backupService, "download").mockResolvedValue("now.jsonl.gz");
  vi.spyOn(backupService, "restore").mockResolvedValue("r1");
});
afterEach(() => vi.restoreAllMocks());

const choose = (f = file) => fireEvent.change(screen.getByLabelText("Choose a backup file"), { target: { files: [f] } });
const openDialog = async () => {
  render(<RestoreCard />);
  choose();
  const button = await screen.findByRole("button", { name: "Restore this backup…" });
  expect(button).toBeDisabled(); // until the way back is saved
  fireEvent.change(screen.getByLabelText("Your password"), { target: { value: "secret" } });
  fireEvent.click(screen.getByRole("button", { name: "Download the current data" }));
  await screen.findByText(/Saved as now\.jsonl\.gz/);
  fireEvent.click(button);
  return screen.findByRole("dialog");
};
const confirm = (dialog: HTMLElement, word = "RESTORE") => {
  fireEvent.change(within(dialog).getByLabelText("Type RESTORE to confirm"), { target: { value: word } });
  fireEvent.change(within(dialog).getByLabelText("Your password"), { target: { value: "secret" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Restore" }));
};

describe("restoring a backup", () => {
  it("compares the file with the current data, in the site's time", async () => {
    render(<RestoreCard />);
    choose();
    const row = (await screen.findByText("Visits")).closest("tr")!;
    expect(within(row).getAllByRole("cell").map((c) => c.textContent)).toEqual(["Visits", "12", "7"]);
    expect(screen.getByText(/10:30/)).toBeInTheDocument();
  });

  it("shows why a file is refused, and goes no further", async () => {
    vi.mocked(backupService.check).mockRejectedValue(new ApiError("This file is empty. Nothing was changed.", 400));
    render(<RestoreCard />);
    choose();
    expect(await screen.findByRole("alert")).toHaveTextContent("This file is empty");
    expect(screen.queryByText(/Restore this backup/)).not.toBeInTheDocument();
  });

  it("needs the exact word, then cannot be closed until it has ended", async () => {
    const status = vi.spyOn(backupService, "status").mockResolvedValue(idle);
    const dialog = await openDialog();
    confirm(dialog, "restore");
    expect(await within(dialog).findByText("Type RESTORE in capital letters")).toBeInTheDocument();
    expect(backupService.restore).not.toHaveBeenCalled();

    status.mockResolvedValueOnce(idle).mockResolvedValue({ ...idle, running: true, phase: "loading", done: 5, total: 10 });
    confirm(dialog);
    await screen.findByText("Loaded 5 of 10 records");
    expect(backupService.restore).toHaveBeenCalledWith(file, "secret");
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Cancel|Reload|^Restore$/ })).not.toBeInTheDocument();

    status.mockResolvedValue(ended(true));
    expect(await screen.findByText("Backup restored", undefined, { timeout: 3000 })).toBeInTheDocument();
  });

  it("shows a failure with its reason, and a wrong password on its field", async () => {
    vi.spyOn(backupService, "status").mockResolvedValueOnce(idle).mockResolvedValue(ended(false, "Nothing was changed."));
    const dialog = await openDialog();
    vi.mocked(backupService.restore).mockRejectedValueOnce(
      new ApiError("Incorrect password", 400, [{ field: "body.password", message: "Incorrect password" }]),
    );
    confirm(dialog);
    expect(await within(dialog).findByText("Incorrect password")).toBeInTheDocument();

    vi.mocked(backupService.status).mockReset().mockResolvedValueOnce(idle).mockResolvedValue(ended(false, "Nothing was changed."));
    confirm(dialog);
    expect(await within(dialog).findByText("The backup was not restored")).toBeInTheDocument();
    expect(within(dialog).getByText("Nothing was changed.")).toBeInTheDocument();
  });

  it("follows a restore whose answer was lost", async () => {
    vi.spyOn(backupService, "status").mockResolvedValueOnce(idle).mockResolvedValue(ended(true));
    vi.mocked(backupService.restore).mockRejectedValue(new ApiError("Cannot reach the server.", 0));
    confirm(await openDialog());
    expect(await screen.findByText("Backup restored")).toBeInTheDocument();
  });
});

describe("downloading", () => {
  it("names the file by this device's time", () => {
    expect(backupFileName(new Date(2027, 0, 5, 9, 7))).toBe("visitor-management-pro-2027-01-05-0907.jsonl.gz");
  });

  it("does not hand over a file that broke off", async () => {
    const res = new Response("part", { status: 200 });
    vi.spyOn(res, "blob").mockRejectedValue(new TypeError("network error"));
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(res));
    await expect(requestFile("/backup/download", { method: "POST" }, "x")).rejects.toThrow("The download was interrupted");
    vi.unstubAllGlobals();
  });
});

describe("data version", () => {
  it("reloads the page when the data was replaced, but not while the result is shown", async () => {
    vi.resetModules();
    const reload = vi.fn();
    const original = window.location;
    Object.defineProperty(window, "location", { configurable: true, value: { ...original, reload } });
    try {
      const { noteDataVersion, holdReload } = await import("@/lib/dataVersion");
      act(() => ["a", "a", null].forEach(noteDataVersion));
      expect(reload).not.toHaveBeenCalled();
      const release = holdReload();
      noteDataVersion("b");
      expect(reload).not.toHaveBeenCalled();
      release();
      await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    } finally {
      Object.defineProperty(window, "location", { configurable: true, value: original });
    }
  });
});
