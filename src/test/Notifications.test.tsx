import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act, within, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { NotificationProvider } from "../context/NotificationContext";
import NotificationBell from "../components/notifications/NotificationBell";
import NotificationToaster, { isInternalLink } from "../components/notifications/NotificationToaster";
import Notifications from "../pages/shared/Notifications/Notifications";
import notificationApi from "../api/notificationApi";
import { creditHub } from "../services/creditHub";
import { formatRelativeTime } from "../utils/relativeTime";
import type { NotificationDto } from "../types";

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({ user: { userId: 1, role: "Debater" }, role: "Debater", isAuthenticated: true, loading: false }),
}));
vi.mock("../api/notificationApi", () => ({
  default: {
    list: vi.fn(),
    getUnreadCount: vi.fn(),
    markRead: vi.fn(),
    markAllRead: vi.fn(),
    remove: vi.fn(),
  },
}));

const api = vi.mocked(notificationApi);
const ok = <T,>(data: T) => ({ success: true, message: "", data }) as never;

const note = (id: number, over: Partial<NotificationDto> = {}): NotificationDto => ({
  notificationId: id,
  type: "TEAM_INVITATION_RECEIVED",
  title: `Lời mời ${id}`,
  message: `Bạn được mời vào đội ${id}`,
  link: `/debater/competitions/${id}`,
  data: null,
  isRead: false,
  createdAt: new Date().toISOString(),
  readAt: null,
  ...over,
});

const Where: React.FC = () => {
  const loc = useLocation();
  return <div data-testid="where">{loc.pathname + loc.search}</div>;
};

const renderApp = () =>
  render(
    <MemoryRouter initialEntries={["/debater/dashboard"]}>
      <NotificationProvider>
        <NotificationBell />
        <NotificationToaster />
        <Where />
      </NotificationProvider>
    </MemoryRouter>
  );

const flush = () => act(async () => { await Promise.resolve(); });
const emit = (n: NotificationDto) => act(() => creditHub.emitNotificationCreated(n));

describe("Notifications: realtime toast and bell", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getUnreadCount.mockResolvedValue(ok({ unreadCount: 0 }));
    api.list.mockResolvedValue(ok({ items: [], totalCount: 0, page: 1, pageSize: 10, unreadCount: 0, hasNextPage: false }));
    api.markRead.mockResolvedValue(ok(note(1, { isRead: true })));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("starts from the Backend's unread count; no badge at 0, '9+' above 9", async () => {
    api.getUnreadCount.mockResolvedValue(ok({ unreadCount: 12 }));
    renderApp();
    expect(await screen.findByTestId("notification-badge")).toHaveTextContent("9+");
    expect(screen.getByRole("button", { name: "Thông báo, 12 chưa đọc" })).toBeInTheDocument();
  });

  it("a NotificationCreated raises the badge and shows a toast with its title and message", async () => {
    renderApp();
    await flush();
    expect(screen.queryByTestId("notification-badge")).not.toBeInTheDocument();
    emit(note(1));
    expect(screen.getByTestId("notification-badge")).toHaveTextContent("1");
    const toast = screen.getByTestId("notification-toast");
    expect(toast).toHaveTextContent("Lời mời 1");
    expect(toast).toHaveTextContent("Bạn được mời vào đội 1");
    expect(screen.getByTestId("notification-toaster")).toHaveAttribute("aria-live", "polite");
    emit(note(1)); // the same one again (replay): nothing changes
    expect(screen.getByTestId("notification-badge")).toHaveTextContent("1");
    expect(screen.getAllByTestId("notification-toast")).toHaveLength(1);
  });

  it("the toast goes away by itself after 5 seconds", async () => {
    vi.useFakeTimers();
    renderApp();
    await flush();
    emit(note(1));
    act(() => {
      vi.advanceTimersByTime(4900);
    });
    expect(screen.getByTestId("notification-toast")).toHaveAttribute("data-closing", "false");
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(screen.getByTestId("notification-toast")).toHaveAttribute("data-closing", "true");
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(screen.queryByTestId("notification-toast")).not.toBeInTheDocument();
    // The notification itself stays unread on the bell
    expect(screen.getByTestId("notification-badge")).toHaveTextContent("1");
  });

  it("hovering stops the countdown; leaving starts it again with the time that was left", async () => {
    vi.useFakeTimers();
    renderApp();
    await flush();
    emit(note(1));
    const toast = screen.getByTestId("notification-toast");
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    fireEvent.mouseEnter(toast);
    act(() => {
      vi.advanceTimersByTime(20000);
    });
    expect(screen.getByTestId("notification-toast")).toHaveAttribute("data-closing", "false");
    fireEvent.mouseLeave(toast);
    act(() => {
      vi.advanceTimersByTime(1900);
    });
    expect(screen.getByTestId("notification-toast")).toHaveAttribute("data-closing", "false");
    act(() => {
      vi.advanceTimersByTime(200 + 300);
    });
    expect(screen.queryByTestId("notification-toast")).not.toBeInTheDocument();
  });

  it("three at a time, the newest on top; the fourth waits until one closes", async () => {
    renderApp();
    await flush();
    [1, 2, 3, 4].forEach((i) => emit(note(i)));
    let toasts = screen.getAllByTestId("notification-toast");
    expect(toasts).toHaveLength(3);
    expect(toasts[0]).toHaveTextContent("Lời mời 3");
    expect(toasts[2]).toHaveTextContent("Lời mời 1");
    expect(screen.queryByText("Lời mời 4")).not.toBeInTheDocument();
    expect(screen.getByTestId("notification-badge")).toHaveTextContent("4");

    vi.useFakeTimers();
    fireEvent.click(within(toasts[2]).getByRole("button", { name: "Đóng thông báo" }));
    act(() => {
      vi.advanceTimersByTime(300);
    });
    toasts = screen.getAllByTestId("notification-toast");
    expect(toasts).toHaveLength(3);
    expect(toasts[0]).toHaveTextContent("Lời mời 4");
  });

  it("clicking a toast marks it read, lowers the badge, goes to its link and closes it", async () => {
    vi.useFakeTimers();
    renderApp();
    await flush();
    emit(note(7, { link: "/debater/competitions/7" }));
    expect(screen.getByTestId("notification-badge")).toHaveTextContent("1");
    await act(async () => {
      fireEvent.click(within(screen.getByTestId("notification-toast")).getByText("Lời mời 7"));
    });
    expect(api.markRead).toHaveBeenCalledWith(7);
    expect(screen.queryByTestId("notification-badge")).not.toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent("/debater/competitions/7");
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(screen.queryByTestId("notification-toast")).not.toBeInTheDocument();
  });

  it("a link with its tab goes there exactly as sent, and the dropdown closes", async () => {
    api.list.mockResolvedValue(
      ok({ items: [note(5, { link: "/debater/competitions/5?tab=teams" })], totalCount: 1, page: 1, pageSize: 10, unreadCount: 1, hasNextPage: false })
    );
    api.getUnreadCount.mockResolvedValue(ok({ unreadCount: 1 }));
    renderApp();
    await screen.findByTestId("notification-badge");
    fireEvent.click(screen.getByTestId("notification-bell"));
    const row = await screen.findByTestId("notification-row");
    await act(async () => {
      fireEvent.click(within(row).getByRole("button"));
    });
    expect(screen.getByTestId("where")).toHaveTextContent("/debater/competitions/5?tab=teams");
    expect(screen.queryByTestId("notification-dropdown")).not.toBeInTheDocument();
  });

  it("no link: it is only marked read, nobody navigates (the dropdown still closes)", async () => {
    api.list.mockResolvedValue(
      ok({ items: [note(6, { link: null })], totalCount: 1, page: 1, pageSize: 10, unreadCount: 1, hasNextPage: false })
    );
    api.getUnreadCount.mockResolvedValue(ok({ unreadCount: 1 }));
    renderApp();
    await screen.findByTestId("notification-badge");
    fireEvent.click(screen.getByTestId("notification-bell"));
    const row = await screen.findByTestId("notification-row");
    await act(async () => {
      fireEvent.click(within(row).getByRole("button"));
    });
    expect(api.markRead).toHaveBeenCalledWith(6);
    expect(screen.getByTestId("where")).toHaveTextContent(/^\/debater\/dashboard$/);
    expect(screen.queryByTestId("notification-badge")).not.toBeInTheDocument();
  });

  it("a link to another site is never followed", async () => {
    renderApp();
    await flush();
    emit(note(8, { link: "https://evil.example/x" }));
    await act(async () => {
      fireEvent.click(within(screen.getByTestId("notification-toast")).getByText("Lời mời 8"));
    });
    expect(screen.getByTestId("where")).toHaveTextContent("/debater/dashboard");
  });

  it("the bell opens a dropdown with the latest ones; clicking one reads it and goes to its page", async () => {
    api.list.mockResolvedValue(
      ok({
        items: [note(2, { title: "Đội được duyệt", type: "TEAM_APPROVED", link: "/debater/competitions/2" }), note(1, { isRead: true })],
        totalCount: 2,
        page: 1,
        pageSize: 10,
        unreadCount: 1,
        hasNextPage: false,
      })
    );
    api.getUnreadCount.mockResolvedValue(ok({ unreadCount: 1 }));
    renderApp();
    await screen.findByTestId("notification-badge");
    fireEvent.click(screen.getByTestId("notification-bell"));
    const rows = await screen.findAllByTestId("notification-row");
    expect(api.list).toHaveBeenCalledWith({ page: 1, pageSize: 10 });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveAttribute("data-unread", "true");
    expect(rows[1]).toHaveAttribute("data-unread", "false");
    expect(within(rows[0]).getByTestId("notification-icon")).toHaveAttribute("data-type", "TEAM_APPROVED");
    expect(within(rows[0]).getByText("vừa xong")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Xem tất cả" })).toHaveAttribute("href", "/debater/notifications");

    await act(async () => {
      fireEvent.click(within(rows[0]).getByRole("button"));
    });
    expect(api.markRead).toHaveBeenCalledWith(2);
    expect(screen.getByTestId("where")).toHaveTextContent("/debater/competitions/2");
    expect(screen.queryByTestId("notification-dropdown")).not.toBeInTheDocument();
    expect(screen.queryByTestId("notification-badge")).not.toBeInTheDocument();
  });

  it("'Đánh dấu tất cả đã đọc' clears the badge; Escape and a click outside close the dropdown", async () => {
    api.getUnreadCount.mockResolvedValue(ok({ unreadCount: 3 }));
    api.list.mockResolvedValue(ok({ items: [note(1)], totalCount: 3, page: 1, pageSize: 10, unreadCount: 3, hasNextPage: false }));
    api.markAllRead.mockResolvedValue(ok({ updated: 3, unreadCount: 0 }));
    renderApp();
    await screen.findByTestId("notification-badge");
    fireEvent.click(screen.getByTestId("notification-bell"));
    await screen.findByText("Lời mời 1");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Đánh dấu tất cả đã đọc/ }));
    });
    expect(api.markAllRead).toHaveBeenCalled();
    expect(screen.queryByTestId("notification-badge")).not.toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("notification-dropdown")).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("notification-bell"));
    expect(screen.getByTestId("notification-dropdown")).toBeInTheDocument();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByTestId("notification-dropdown")).not.toBeInTheDocument();
  });

  it("a failed load shows the error with 'Thử lại', which asks again", async () => {
    api.list.mockRejectedValueOnce({ success: false, status: 500 });
    renderApp();
    await flush();
    fireEvent.click(screen.getByTestId("notification-bell"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Không tải được thông báo");
    api.list.mockResolvedValueOnce(ok({ items: [note(5)], totalCount: 1, page: 1, pageSize: 10, unreadCount: 1, hasNextPage: false }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    });
    expect(await screen.findByText("Lời mời 5")).toBeInTheDocument();
  });

  it("without a provider (small pages) the bell is just there, with no badge", () => {
    render(
      <MemoryRouter>
        <NotificationBell />
      </MemoryRouter>
    );
    expect(screen.getByRole("button", { name: "Thông báo" })).toBeInTheDocument();
    expect(screen.queryByTestId("notification-badge")).not.toBeInTheDocument();
  });
});

describe("Notifications page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getUnreadCount.mockResolvedValue(ok({ unreadCount: 2 }));
    api.remove.mockResolvedValue(ok({ notificationId: 1 }));
    api.markRead.mockResolvedValue(ok(note(1, { isRead: true })));
  });

  const renderPage = () =>
    render(
      <MemoryRouter initialEntries={["/debater/notifications"]}>
        <NotificationProvider>
          <NotificationBell />
          <Notifications />
          <Where />
        </NotificationProvider>
      </MemoryRouter>
    );

  it("lists, loads more, filters unread and deletes one (an unread one lowers the badge)", async () => {
    api.list.mockImplementation(((q: { page?: number; unreadOnly?: boolean }) => {
      if (q.unreadOnly) return Promise.resolve(ok({ items: [note(1)], totalCount: 1, page: 1, pageSize: 20, unreadCount: 2, hasNextPage: false }));
      return Promise.resolve(
        q.page === 2
          ? ok({ items: [note(3, { isRead: true })], totalCount: 3, page: 2, pageSize: 20, unreadCount: 2, hasNextPage: false })
          : ok({ items: [note(1), note(2)], totalCount: 3, page: 1, pageSize: 20, unreadCount: 2, hasNextPage: true })
      );
    }) as never);
    renderPage();
    expect(await screen.findByText("Lời mời 2")).toBeInTheDocument();
    expect(screen.getAllByTestId("notification-row")).toHaveLength(2);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Tải thêm" }));
    });
    expect(api.list).toHaveBeenLastCalledWith({ page: 2, pageSize: 20, unreadOnly: false });
    expect(await screen.findByText("Lời mời 3")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Tải thêm" })).not.toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Xóa thông báo: Lời mời 1" }));
    });
    expect(api.remove).toHaveBeenCalledWith(1);
    await waitFor(() => expect(screen.queryByText("Lời mời 1")).not.toBeInTheDocument());
    expect(screen.getByTestId("notification-badge")).toHaveTextContent("1");

    await act(async () => {
      fireEvent.click(screen.getByRole("tab", { name: /Chưa đọc/ }));
    });
    expect(api.list).toHaveBeenLastCalledWith({ page: 1, pageSize: 20, unreadOnly: true });
  });

  it("empty: 'Chưa có thông báo nào'", async () => {
    api.list.mockResolvedValue(ok({ items: [], totalCount: 0, page: 1, pageSize: 20, unreadCount: 0, hasNextPage: false }));
    renderPage();
    expect(await screen.findAllByText("Chưa có thông báo nào")).not.toHaveLength(0);
  });
});

describe("formatRelativeTime", () => {
  const now = Date.parse("2026-12-02T10:00:00Z");
  it("says it the Vietnamese way, and reads a time without 'Z' as UTC", () => {
    expect(formatRelativeTime("2026-12-02T09:59:40Z", now)).toBe("vừa xong");
    expect(formatRelativeTime("2026-12-02T09:55:00Z", now)).toBe("5 phút trước");
    expect(formatRelativeTime("2026-12-02T09:55:00", now)).toBe("5 phút trước");
    expect(formatRelativeTime("2026-12-02T07:00:00Z", now)).toBe("3 giờ trước");
    expect(formatRelativeTime("2026-11-29T10:00:00Z", now)).toBe("3 ngày trước");
    expect(formatRelativeTime("not a date", now)).toBe("");
  });
});

describe("isInternalLink", () => {
  it("only in-app paths", () => {
    expect(isInternalLink("/debater/competitions/5?tab=bracket")).toBe(true);
    for (const bad of [null, "", "https://x.vn", "//x.vn", "/\\x.vn", "javascript:alert(1)", "debater/x"]) {
      expect(isInternalLink(bad as string | null)).toBe(false);
    }
  });
});
