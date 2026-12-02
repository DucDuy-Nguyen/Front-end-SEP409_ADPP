import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { OrganizerTermsBlocker, OrganizerTermsGate } from "../components/terms/OrganizerTermsGate";
import TermsViewer, { extractHeadings } from "../components/terms/TermsViewer";
import CompetitionDetailPage from "../pages/debater/Competitions/CompetitionDetailPage";
import termsApi from "../api/termsApi";
import competitionApi from "../api/competitionApi";

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({ user: { userId: 7, fullName: "An", role: "Debater" }, role: "Debater", isAuthenticated: true, logout: vi.fn() }),
}));
vi.mock("../components/competition/bracket/CompetitionBracketView", () => ({ default: () => <p>bracket view</p> }));
vi.mock("../api/termsApi", () => ({
  default: { getTerms: vi.fn(), getMine: vi.fn(), acceptOrganizer: vi.fn(), acceptParticipant: vi.fn() },
}));
vi.mock("../api/competitionApi", () => ({
  default: {
    getCompetitionById: vi.fn(),
    getMyRegistration: vi.fn(),
    getJudges: vi.fn(),
    registerIndividual: vi.fn(),
    getTeams: vi.fn(),
  },
}));

const terms = vi.mocked(termsApi);
const comp = vi.mocked(competitionApi);
const ok = <T,>(data: T) => ({ success: true, message: "", data }) as never;

const doc = (version: string, extra = "") => ({
  type: "organizer",
  version,
  effectiveDate: "2026-01-01",
  title: "Quy định dành cho ban tổ chức",
  content: `## Điều 1. Phạm vi\n\nNội dung điều 1 ${extra}\n\n## Điều 2. Trách nhiệm\n\n- Mục A\n- Mục B\n\n| Cột | Giá trị |\n| --- | --- |\n| a | b |\n`,
});

/** jsdom has no layout: say how big the text is and where the reader has scrolled to. */
const layout = { scrollHeight: 1000, clientHeight: 300 };
let restore: Array<() => void> = [];
const stubLayout = () => {
  const define = (name: string, get: () => number) => {
    const d = Object.getOwnPropertyDescriptor(HTMLElement.prototype, name);
    Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get });
    restore.push(() => (d ? Object.defineProperty(HTMLElement.prototype, name, d) : delete (HTMLElement.prototype as unknown as Record<string, unknown>)[name]));
  };
  define("scrollHeight", () => layout.scrollHeight);
  define("clientHeight", () => layout.clientHeight);
};
const scrollToEnd = () => {
  const frame = screen.getByTestId("terms-frame");
  Object.defineProperty(frame, "scrollTop", { configurable: true, value: layout.scrollHeight - layout.clientHeight });
  fireEvent.scroll(frame);
};

describe("TermsViewer", () => {
  beforeEach(() => {
    stubLayout();
    layout.scrollHeight = 1000;
  });
  afterEach(() => {
    restore.forEach((r) => r());
    restore = [];
  });

  it("title, version, table of contents of the ## headings, a table, and no raw HTML", () => {
    const d = { ...doc("2.0"), content: `${doc("2.0").content}\n<script>window.hacked = true</script>\n<b>raw</b>\n` };
    render(<TermsViewer terms={d} />);
    expect(screen.getByRole("heading", { name: "Quy định dành cho ban tổ chức" })).toBeInTheDocument();
    expect(screen.getByTestId("terms-version")).toHaveTextContent("Phiên bản 2.0 · hiệu lực 01/01/2026");
    const toc = screen.getByRole("navigation", { name: "Mục lục" });
    expect(within(toc).getAllByRole("button").map((b) => b.textContent)).toEqual(["Điều 1. Phạm vi", "Điều 2. Trách nhiệm"]);
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getByText("Mục B")).toBeInTheDocument();
    expect((window as unknown as { hacked?: boolean }).hacked).toBeUndefined();
    expect(document.querySelector("script")).toBeNull();
    expect(screen.getByTestId("terms-frame").querySelector("b")).toBeNull();
  });

  it("reports the end only once the reader has scrolled there", () => {
    const onEnd = vi.fn();
    render(<TermsViewer terms={doc("1.0")} onReachedEnd={onEnd} />);
    expect(onEnd).not.toHaveBeenCalled();
    scrollToEnd();
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it("a text with nothing to scroll counts as read", () => {
    layout.scrollHeight = 300;
    const onEnd = vi.fn();
    render(<TermsViewer terms={doc("1.0")} onReachedEnd={onEnd} />);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it("extractHeadings ignores code fences and ### headings", () => {
    expect(extractHeadings("## A\n```\n## not\n```\n### sub\n## B").map((h) => h.text)).toEqual(["A", "B"]);
  });
});

describe("Organizer terms: the blocking screen", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    stubLayout();
    layout.scrollHeight = 1000;
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    restore.forEach((r) => r());
    restore = [];
  });

  const flush = () => act(async () => void (await vi.advanceTimersByTimeAsync(0)));
  const button = () => screen.getByRole("button", { name: "Tôi đã đọc và đồng ý" });

  const renderBlocker = (onAccepted = vi.fn()) => {
    render(
      <MemoryRouter>
        <OrganizerTermsBlocker onAccepted={onAccepted} />
      </MemoryRouter>
    );
    return onAccepted;
  };

  it("the button needs all three: scrolled to the end, 10 seconds on the screen, the box ticked; then it sends the version it showed", async () => {
    terms.getTerms.mockResolvedValue(ok(doc("2.0")));
    terms.acceptOrganizer.mockResolvedValue(ok({}));
    const onAccepted = renderBlocker();
    await flush();
    expect(button()).toBeDisabled();

    // ticked + 10 seconds, but never scrolled: still off
    fireEvent.click(screen.getByRole("checkbox"));
    await act(async () => void (await vi.advanceTimersByTimeAsync(10_000)));
    expect(button()).toBeDisabled();

    // scrolled to the end: now all three
    scrollToEnd();
    expect(button()).toBeEnabled();
    await act(async () => {
      fireEvent.click(button());
    });
    expect(terms.acceptOrganizer).toHaveBeenCalledWith("2.0");
    expect(onAccepted).toHaveBeenCalledTimes(1);
  });

  it("scrolled and ticked is not enough before the 10 seconds are over", async () => {
    terms.getTerms.mockResolvedValue(ok(doc("2.0")));
    renderBlocker();
    await flush();
    scrollToEnd();
    fireEvent.click(screen.getByRole("checkbox"));
    expect(button()).toBeDisabled();
    await act(async () => void (await vi.advanceTimersByTimeAsync(9_000)));
    expect(button()).toBeDisabled();
    await act(async () => void (await vi.advanceTimersByTimeAsync(1_000)));
    expect(button()).toBeEnabled();
  });

  it("scrolled and 10 seconds but not ticked: still off", async () => {
    terms.getTerms.mockResolvedValue(ok(doc("2.0")));
    renderBlocker();
    await flush();
    scrollToEnd();
    await act(async () => void (await vi.advanceTimersByTimeAsync(10_000)));
    expect(button()).toBeDisabled();
  });

  it("TERMS_VERSION_OUTDATED: the new text is fetched, all three conditions start again, and the person is told", async () => {
    terms.getTerms.mockResolvedValueOnce(ok(doc("2.0"))).mockResolvedValue(ok(doc("3.0")));
    terms.acceptOrganizer.mockRejectedValue({ status: 409, code: "TERMS_VERSION_OUTDATED", message: "cũ" });
    const onAccepted = renderBlocker();
    await flush();
    scrollToEnd();
    fireEvent.click(screen.getByRole("checkbox"));
    await act(async () => void (await vi.advanceTimersByTimeAsync(10_000)));
    expect(button()).toBeEnabled();
    await act(async () => {
      fireEvent.click(button());
    });
    await flush();
    expect(terms.getTerms).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId("terms-version")).toHaveTextContent("Phiên bản 3.0");
    expect(screen.getByTestId("terms-notice")).toHaveTextContent("Quy định vừa được cập nhật, vui lòng đọc lại");
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    expect(button()).toBeDisabled();
    expect(onAccepted).not.toHaveBeenCalled();
    // and it works again for the new version
    scrollToEnd();
    fireEvent.click(screen.getByRole("checkbox"));
    expect(button()).toBeDisabled();
    await act(async () => void (await vi.advanceTimersByTimeAsync(10_000)));
    expect(button()).toBeEnabled();
  });

  it("the gate: needsAcceptance=false shows no blocking screen", async () => {
    terms.getMine.mockResolvedValue(ok({ participant: {}, organizer: { currentVersion: "2.0", acceptedVersion: "2.0", acceptedAt: "2026-01-02T00:00:00Z", needsAcceptance: false } }));
    render(
      <MemoryRouter>
        <OrganizerTermsGate>
          <p>trang organizer</p>
        </OrganizerTermsGate>
      </MemoryRouter>
    );
    await flush();
    expect(screen.getByText("trang organizer")).toBeVisible();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(terms.getTerms).not.toHaveBeenCalled();
  });

  it("the gate: needsAcceptance=true blocks the page (it cannot be closed) and the page is hidden", async () => {
    terms.getMine.mockResolvedValue(ok({ participant: {}, organizer: { currentVersion: "2.0", acceptedVersion: null, acceptedAt: null, needsAcceptance: true } }));
    terms.getTerms.mockResolvedValue(ok(doc("2.0")));
    render(
      <MemoryRouter>
        <OrganizerTermsGate>
          <p>trang organizer</p>
        </OrganizerTermsGate>
      </MemoryRouter>
    );
    await flush();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("trang organizer")).not.toBeVisible();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Đăng xuất/ })).toBeEnabled();
  });

  it("the gate: when the Backend cannot say, nobody is locked out", async () => {
    terms.getMine.mockRejectedValue({ status: 500 });
    render(
      <MemoryRouter>
        <OrganizerTermsGate>
          <p>trang organizer</p>
        </OrganizerTermsGate>
      </MemoryRouter>
    );
    await flush();
    expect(screen.getByText("trang organizer")).toBeVisible();
  });
});

describe("Participant terms on the competition page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    comp.getMyRegistration.mockResolvedValue({ success: false, message: "" } as never);
    comp.getTeams.mockResolvedValue(ok([]));
    comp.getJudges.mockResolvedValue(ok([]));
    comp.getCompetitionById.mockResolvedValue(
      ok({
        competitionId: 9,
        title: "Giải mùa xuân",
        createdBy: 99,
        competitionType: "INDIVIDUAL",
        registrationStart: "2026-12-01T00:00:00Z",
        registrationEnd: "2026-12-05T00:00:00Z",
        startDate: "2026-12-10T00:00:00Z",
        status: "OpenRegistration",
        isPublic: true,
        createdAt: "2026-11-01T00:00:00Z",
      })
    );
    terms.getTerms.mockResolvedValue(ok({ ...doc("1.0"), type: "participant", title: "Quy định dành cho thí sinh" }));
  });

  const Where = () => <p data-testid="where">{useLocation().pathname}</p>;
  const renderPage = () =>
    render(
      <MemoryRouter initialEntries={["/debater/competitions/9"]}>
        <Routes>
          <Route
            path="/debater/competitions/:id"
            element={
              <>
                <CompetitionDetailPage />
                <Where />
              </>
            }
          />
        </Routes>
      </MemoryRouter>
    );
  const registerBtn = () => screen.getByRole("button", { name: "Đăng ký tham gia" });
  const goToRegistration = async () => {
    await screen.findByRole("heading", { name: "Giải mùa xuân" });
    fireEvent.click(screen.getByRole("button", { name: /Đọc quy định & đăng ký/ }));
    await screen.findByTestId("participant-terms");
  };

  it("one place to register: the header only leads to the Đăng ký tab, and there the terms are already on the page", async () => {
    renderPage();
    await goToRegistration();
    expect(screen.getAllByRole("button", { name: /Đăng ký tham gia/ })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: /Đọc quy định & đăng ký/ })).not.toBeInTheDocument();
    expect(screen.getByTestId("terms-version")).toHaveTextContent("Phiên bản 1.0");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  describe("the text must be read to the end", () => {
    beforeEach(() => {
      stubLayout();
      layout.scrollHeight = 1000;
    });
    afterEach(() => {
      restore.forEach((r) => r());
      restore = [];
    });

    it("the box and Đăng ký stay off until the reader has scrolled to the end", async () => {
      renderPage();
      await goToRegistration();
      const box = screen.getByRole("checkbox");
      expect(box).toBeDisabled();
      expect(registerBtn()).toBeDisabled();
      expect(screen.getByTestId("terms-read-hint")).toBeInTheDocument();
      scrollToEnd();
      expect(box).toBeEnabled();
      expect(screen.queryByTestId("terms-read-hint")).not.toBeInTheDocument();
      // read, but not ticked: still off
      expect(registerBtn()).toBeDisabled();
      fireEvent.click(box);
      expect(registerBtn()).toBeEnabled();
    });

    it("TERMS_VERSION_OUTDATED: new text, the box is off again until it is read again, the notice shows, nobody registers", async () => {
      terms.acceptParticipant.mockRejectedValue({ status: 409, code: "TERMS_VERSION_OUTDATED", message: "cũ" });
      renderPage();
      await goToRegistration();
      scrollToEnd();
      const before = terms.getTerms.mock.calls.length;
      fireEvent.click(screen.getByRole("checkbox"));
      await act(async () => {
        fireEvent.click(registerBtn());
      });
      await waitFor(() => expect(terms.getTerms.mock.calls.length).toBeGreaterThan(before));
      expect(await screen.findByTestId("terms-notice")).toHaveTextContent("Quy định vừa được cập nhật, vui lòng đọc lại");
      expect(screen.getByRole("checkbox")).not.toBeChecked();
      expect(screen.getByRole("checkbox")).toBeDisabled();
      expect(comp.registerIndividual).not.toHaveBeenCalled();
    });
  });

  it("Đăng ký accepts (this competition, the version read) first and registers after", async () => {
    const order: string[] = [];
    terms.acceptParticipant.mockImplementation(async () => (order.push("accept"), ok({})));
    comp.registerIndividual.mockImplementation(async () => (order.push("register"), ok({})));
    renderPage();
    await goToRegistration();
    expect(registerBtn()).toBeDisabled();
    expect(screen.getAllByText(/ADPP không giữ hay chi trả tiền thưởng/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("checkbox"));
    expect(registerBtn()).toBeEnabled();
    await act(async () => {
      fireEvent.click(registerBtn());
    });
    await waitFor(() => expect(comp.registerIndividual).toHaveBeenCalledWith(9));
    expect(terms.acceptParticipant).toHaveBeenCalledWith("1.0", 9);
    expect(order).toEqual(["accept", "register"]);
  });

  it("PARTICIPANT_TERMS_REQUIRED from the Backend: unticks and asks to read again, on the page", async () => {
    terms.acceptParticipant.mockResolvedValue(ok({}));
    comp.registerIndividual.mockRejectedValue({ status: 409, code: "PARTICIPANT_TERMS_REQUIRED", message: "cần đồng ý" });
    renderPage();
    await goToRegistration();
    fireEvent.click(screen.getByRole("checkbox"));
    await act(async () => {
      fireEvent.click(registerBtn());
    });
    expect(await screen.findByTestId("terms-notice")).toHaveTextContent("Bạn cần đọc và đồng ý quy định");
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
