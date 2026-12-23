import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import ThemeToggle from "@/components/common/ThemeToggle";
import { ThemeProvider } from "./ThemeContext";

const renderToggle = () =>
  render(
    <ThemeProvider>
      <ThemeToggle />
    </ThemeProvider>,
  );
const isDark = () => document.documentElement.classList.contains("dark");

describe("ThemeProvider", () => {
  beforeEach(() => localStorage.clear());

  it("starts dark, and saves nothing until someone chooses", () => {
    renderToggle();
    expect(isDark()).toBe(true);
    expect(localStorage.getItem("theme")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Switch to light theme" }));
    expect(isDark()).toBe(false);
    expect(localStorage.getItem("theme")).toBe("light");
  });

  it("keeps a saved light theme", () => {
    localStorage.setItem("theme", "light");
    renderToggle();
    expect(isDark()).toBe(false);
    expect(screen.getByRole("button", { name: "Switch to dark theme" })).toBeInTheDocument();
  });
});
