import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Settings from "../pages/debater/Settings/Settings";
import userApi from "../api/userApi";

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({
    user: { userId: 1, userCode: null, fullName: "An", email: "an@x.vn", role: "Debater", roles: ["Debater"] },
    setUser: vi.fn(),
    role: "Debater",
    isAuthenticated: true,
    loading: false,
  }),
}));
vi.mock("../hooks/useTheme", () => ({
  useTheme: () => ({ theme: "light", themeMode: "light", setThemeMode: vi.fn(), setTheme: vi.fn(), toggleTheme: vi.fn() }),
}));
vi.mock("../api/userApi", () => ({ default: { getMyProfile: vi.fn(), updateMyProfile: vi.fn() } }));
vi.mock("../api/authApi", () => ({ default: { changePassword: vi.fn() } }));

const getProfile = vi.mocked(userApi.getMyProfile);
const profile = (userCode: string | null) =>
  ({ success: true, message: "", data: { fullName: "An", email: "an@x.vn", userCode } }) as never;

describe("Settings › Tài khoản: the public ID", () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows 'ID người dùng' (upper case) with a copy button", async () => {
    getProfile.mockResolvedValue(profile("k9x2a"));
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(
      <MemoryRouter>
        <Settings />
      </MemoryRouter>
    );
    expect(await screen.findByText("ID người dùng")).toBeInTheDocument();
    expect(screen.getByTestId("user-code")).toHaveTextContent("K9X2A");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Sao chép ID K9X2A" }));
    });
    expect(writeText).toHaveBeenCalledWith("K9X2A");
  });

  it("nothing about an ID when the Backend sent none", async () => {
    getProfile.mockResolvedValue(profile(null));
    render(
      <MemoryRouter>
        <Settings />
      </MemoryRouter>
    );
    await waitFor(() => expect(getProfile).toHaveBeenCalled());
    expect(screen.queryByText("ID người dùng")).not.toBeInTheDocument();
  });
});
