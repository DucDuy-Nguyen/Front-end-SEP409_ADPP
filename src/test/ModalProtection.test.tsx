import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Modal from "../components/common/Modal";
import CompetitionFormModal from "../components/competition/management/CompetitionFormModal";

const mockCreateCompetition = vi.fn();

vi.mock("../api/competitionApi", () => ({
  default: {
    createCompetition: (...args: unknown[]) => mockCreateCompetition(...args),
    patchCompetition: vi.fn(),
    uploadImage: vi.fn(),
  },
}));

vi.mock("../hooks/useCredit", () => ({
  useCredit: () => ({
    organizerEntitlements: {
      totalRemainingRights: 100,
      totalGrantedRights: 100,
      totalUsedRights: 0,
      remainingByScale: { SMALL: 0, MEDIUM: 0, LARGE: 100 },
      entitlements: [],
    },
    refreshEntitlements: vi.fn().mockResolvedValue(undefined),
    loading: false,
  }),
}));

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({ role: "Organizer" }),
}));

vi.mock("../components/terms/OrganizerTermsGate", () => ({
  useOrganizerTerms: () => ({ openOrganizerTerms: vi.fn() }),
}));

describe("Modal & CompetitionFormModal — Accidental Close & Unsaved Changes Protection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("does not close Modal on backdrop click when closeOnOutsideClick=false", () => {
    const onClose = vi.fn();
    render(
      <Modal isOpen={true} onClose={onClose} title="Test Modal" closeOnOutsideClick={false}>
        <p>Body</p>
      </Modal>
    );

    const backdrop = screen.getByTestId("modal-backdrop");
    fireEvent.mouseDown(backdrop);
    fireEvent.click(backdrop);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("does not close Modal when mouseDown starts inside dialog and click/release ends on backdrop", () => {
    const onClose = vi.fn();
    render(
      <Modal isOpen={true} onClose={onClose} title="Test Modal" closeOnOutsideClick={true}>
        <input aria-label="Inside input" defaultValue="hello" />
      </Modal>
    );

    const input = screen.getByLabelText("Inside input");
    const backdrop = screen.getByTestId("modal-backdrop");

    fireEvent.mouseDown(input);
    fireEvent.mouseUp(backdrop);
    fireEvent.click(backdrop);

    expect(onClose).not.toHaveBeenCalled();
  });

  it("does not close Modal on Escape when closeOnEscape=false or disableClose=true", () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <Modal isOpen={true} onClose={onClose} title="Test Modal" closeOnEscape={false}>
        <p>Body</p>
      </Modal>
    );

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();

    rerender(
      <Modal isOpen={true} onClose={onClose} title="Test Modal" closeOnEscape={true} disableClose={true}>
        <p>Body</p>
      </Modal>
    );
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Đóng" }));
    expect(onClose).not.toHaveBeenCalled();
  });

  it("CompetitionFormModal ignores backdrop click, outside drag, and Escape", () => {
    const onClose = vi.fn();
    render(
      <MemoryRouter>
        <CompetitionFormModal isOpen={true} onClose={onClose} onSuccess={vi.fn()} />
      </MemoryRouter>
    );

    const backdrop = screen.getByTestId("modal-backdrop");
    const titleInput = screen.getByPlaceholderText(/Ví dụ: Giải Tranh Biện Sinh Viên/i);

    fireEvent.change(titleInput, { target: { value: "Giải tranh biện mùa xuân" } });
    fireEvent.mouseDown(backdrop);
    fireEvent.click(backdrop);
    fireEvent.mouseDown(titleInput);
    fireEvent.click(backdrop);
    fireEvent.keyDown(window, { key: "Escape" });

    expect(onClose).not.toHaveBeenCalled();
    expect(screen.queryByText("Hủy tạo cuộc thi?")).not.toBeInTheDocument();
  });

  it("CompetitionFormModal closes immediately on X/Hủy when untouched, and confirms when dirty", () => {
    const onClose = vi.fn();
    render(
      <MemoryRouter>
        <CompetitionFormModal isOpen={true} onClose={onClose} onSuccess={vi.fn()} />
      </MemoryRouter>
    );

    // Untouched: Hủy closes directly
    fireEvent.click(screen.getByRole("button", { name: "Hủy" }));
    expect(onClose).toHaveBeenCalledTimes(1);

    // Dirty: X opens discard confirmation, Tiếp tục chỉnh sửa preserves data
    const titleInput = screen.getByPlaceholderText(/Ví dụ: Giải Tranh Biện Sinh Viên/i);
    fireEvent.change(titleInput, { target: { value: "Cuộc thi chưa lưu" } });
    fireEvent.click(screen.getByRole("button", { name: "Đóng" }));

    expect(screen.getByText("Hủy tạo cuộc thi?")).toBeInTheDocument();
    expect(
      screen.getByText("Thông tin bạn vừa nhập chưa được lưu. Nếu thoát, các thay đổi sẽ bị mất.")
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Tiếp tục chỉnh sửa" }));
    expect(screen.queryByText("Hủy tạo cuộc thi?")).not.toBeInTheDocument();
    expect(titleInput).toHaveValue("Cuộc thi chưa lưu");
    expect(onClose).toHaveBeenCalledTimes(1);

    // Clicking Hủy -> Thoát không lưu closes modal
    fireEvent.click(screen.getByRole("button", { name: "Hủy" }));
    fireEvent.click(screen.getByRole("button", { name: "Thoát không lưu" }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("preserves form data when API fails and prevents double submit while request is in flight", async () => {
    let resolveCreate: ((val: unknown) => void) | undefined;
    mockCreateCompetition.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveCreate = resolve;
        })
    );

    const onClose = vi.fn();
    render(
      <MemoryRouter>
        <CompetitionFormModal isOpen={true} onClose={onClose} onSuccess={vi.fn()} />
      </MemoryRouter>
    );

    const titleInput = screen.getByPlaceholderText(/Ví dụ: Giải Tranh Biện Sinh Viên/i);
    fireEvent.change(titleInput, { target: { value: "Giải đấu thử nghiệm" } });

    const submitBtn = screen.getByRole("button", { name: "Tạo cuộc thi" });
    fireEvent.click(submitBtn);
    fireEvent.click(submitBtn);

    expect(mockCreateCompetition).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Đang lưu..." })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Đóng" })).toBeDisabled();

    // Simulate API failure -> keeps data
    resolveCreate?.({ success: false, message: "Lỗi máy chủ tạm thời" });

    expect(await screen.findByText("Lỗi máy chủ tạm thời")).toBeInTheDocument();
    expect(titleInput).toHaveValue("Giải đấu thử nghiệm");
    expect(onClose).not.toHaveBeenCalled();
  });
});
