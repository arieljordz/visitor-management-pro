import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Dialog, DialogTitle } from "@/components/ui/dialog";
import { ResponsiveDialogContent } from "@/components/ui/responsive-dialog";
import PaginationControls from "./PaginationControls";
import AdminCard from "@/components/ui/AdminCard";
import AdminTable from "@/components/ui/AdminTable";
import FitToWidth from "./FitToWidth";
import { resetViewport, setViewportWidth } from "@/test/viewport";

describe("ResponsiveDialogContent", () => {
  it("is a bottom sheet below md and a centred modal from md up", () => {
    render(
      <Dialog open>
        <ResponsiveDialogContent aria-describedby={undefined}>
          <DialogTitle>Sheet</DialogTitle>
        </ResponsiveDialogContent>
      </Dialog>,
    );
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveClass("max-md:bottom-0", "max-md:top-auto", "max-md:rounded-t-xl", "overflow-y-auto");
    expect(dialog).toHaveClass("top-[50%]"); // desktop centring is kept
    expect(dialog).not.toHaveClass("max-md:h-dvh");
  });

  it("fills the phone screen when fullScreen", () => {
    render(
      <Dialog open>
        <ResponsiveDialogContent fullScreen aria-describedby={undefined}>
          <DialogTitle>Camera</DialogTitle>
        </ResponsiveDialogContent>
      </Dialog>,
    );
    expect(screen.getByRole("dialog")).toHaveClass("max-md:h-dvh", "max-md:rounded-none");
  });
});

describe("PaginationControls on phones", () => {
  const setup = (currentPage: number, totalPages: number) => {
    const onPageChange = vi.fn();
    render(
      <PaginationControls
        currentPage={currentPage}
        totalPages={totalPages}
        totalRecords={42}
        itemsPerPage={10}
        onPageChange={onPageChange}
        onItemsPerPageChange={vi.fn()}
      />,
    );
    return onPageChange;
  };

  it("shows Page X of Y with prev/next buttons", () => {
    const onPageChange = setup(2, 5);
    expect(screen.getByText("42 total")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(onPageChange).toHaveBeenCalledWith(3);
    fireEvent.click(screen.getByRole("button", { name: "Previous page" }));
    expect(onPageChange).toHaveBeenCalledWith(1);
  });

  it("disables prev on the first page and next on the last", () => {
    setup(1, 1);
    expect(screen.getByRole("button", { name: "Previous page" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();
  });
});

describe("AdminCard", () => {
  it("wraps its header so actions drop below the title on phones", () => {
    render(
      <AdminCard title="List" headerActions={<button>Add</button>}>
        body
      </AdminCard>,
    );
    const actions = screen.getByRole("button", { name: "Add" }).parentElement!;
    expect(actions).toHaveClass("w-full", "sm:w-auto");
    expect(actions.parentElement).toHaveClass("flex-wrap");
  });
});

describe("AdminTable", () => {
  const columns = [
    { key: "name", header: "Name", sortable: true },
    { key: "email", header: "Email", hideBelow: "lg" as const },
  ];
  const data = [{ id: "1", name: "Ada", email: "ada@example.test" }];
  const card = (row: { name: string }) => <article aria-label={row.name}>{row.name}</article>;

  afterEach(resetViewport);

  it("renders a table with hidden-below columns on wider screens", () => {
    setViewportWidth(1024);
    render(<AdminTable columns={columns} data={data} renderMobileCard={card} />);
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Email" })).toHaveClass("hidden", "lg:table-cell");
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
  });

  it("renders cards on a phone, but only when a card renderer is given", () => {
    setViewportWidth(360);
    const { unmount } = render(<AdminTable columns={columns} data={data} renderMobileCard={card} onSort={vi.fn()} />);
    expect(screen.getByRole("article", { name: "Ada" })).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    unmount();

    render(<AdminTable columns={columns} data={data} />);
    expect(screen.getByRole("table")).toBeInTheDocument();
  });
});

describe("FitToWidth", () => {
  const box = (prop: "offsetWidth" | "offsetHeight" | "clientWidth", value: (el: HTMLElement) => number) =>
    vi.spyOn(HTMLElement.prototype, prop, "get").mockImplementation(function (this: HTMLElement) {
      return value(this);
    });

  afterEach(() => vi.restoreAllMocks());

  it("scales the preview down on a narrow screen, with print overrides", () => {
    box("offsetWidth", () => 384); // a 4in badge
    box("offsetHeight", () => 288);
    box("clientWidth", () => 328); // a 360px phone minus padding
    render(
      <FitToWidth>
        <div>badge</div>
      </FitToWidth>,
    );
    const preview = screen.getByTestId("badge-preview");
    expect(preview).toHaveClass("print:h-auto", "print:w-auto");
    expect(preview.style.getPropertyValue("--fit-w")).toBe("328px");
    expect(Number(preview.style.getPropertyValue("--fit-scale"))).toBeCloseTo(328 / 384);
    expect(screen.getByText("badge").parentElement).toHaveClass("print:[transform:none]");
  });

  it("leaves the preview alone when it fits", () => {
    box("offsetWidth", () => 384);
    box("offsetHeight", () => 288);
    box("clientWidth", () => 900);
    render(
      <FitToWidth>
        <div>badge</div>
      </FitToWidth>,
    );
    expect(screen.getByTestId("badge-preview").style.getPropertyValue("--fit-scale")).toBe("");
  });
});
