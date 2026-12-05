import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import AbandonmentStatusBanner from "../components/debate/room/AbandonmentStatusBanner";
import type { ParticipantDto } from "../types/debate.types";

const makeParticipant = (over: Partial<ParticipantDto> = {}): ParticipantDto => ({
  participantId: 1,
  userId: 10,
  speakerName: "Alice",
  isAI: false,
  side: 1,
  joinedAt: new Date().toISOString(),
  connectionStatus: "Connected",
  disconnectReason: "None",
  ...over,
});

describe("AbandonmentStatusBanner", () => {
  it("shows voluntary leave banner, countdown, and Rejoin Match button", () => {
    const onRejoin = vi.fn();
    const deadline = new Date(Date.now() + 55_000).toISOString();
    render(
      <AbandonmentStatusBanner
        isPaused
        abandonmentType="OnePlayerAbsent"
        abandonmentDeadlineUtc={deadline}
        participants={[
          makeParticipant({ connectionStatus: "LeftMatch", disconnectReason: "VoluntaryLeave" }),
          makeParticipant({ participantId: 2, userId: 20, speakerName: "Bob", side: 2 }),
        ]}
        canRejoin
        onRejoin={onRejoin}
      />
    );

    expect(screen.getByTestId("abandonment-status-banner")).toHaveTextContent(
      "A player has left the match. Waiting for reconnection."
    );
    expect(screen.getByText("Left Match")).toBeInTheDocument();
    expect(screen.getByTestId("abandonment-countdown")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("rejoin-match-btn"));
    expect(onRejoin).toHaveBeenCalledTimes(1);
  });

  it("shows unexpected disconnect message when a player lost connection", () => {
    const deadline = new Date(Date.now() + 175_000).toISOString();
    render(
      <AbandonmentStatusBanner
        isPaused
        abandonmentType="OnePlayerAbsent"
        abandonmentDeadlineUtc={deadline}
        participants={[
          makeParticipant({ connectionStatus: "Disconnected", disconnectReason: "UnexpectedDisconnect" }),
        ]}
      />
    );

    expect(screen.getByTestId("abandonment-status-banner")).toHaveTextContent(
      "A player has lost connection. Additional reconnection time has been granted."
    );
    expect(screen.getByText("Disconnected")).toBeInTheDocument();
  });

  it("shows both-teams-missing cancellation warning when BothSidesAbsent", () => {
    const deadline = new Date(Date.now() + 28_000).toISOString();
    render(
      <AbandonmentStatusBanner
        isPaused
        abandonmentType="BothSidesAbsent"
        abandonmentDeadlineUtc={deadline}
        participants={[
          makeParticipant({ connectionStatus: "LeftMatch", disconnectReason: "VoluntaryLeave" }),
          makeParticipant({ participantId: 2, userId: 20, speakerName: "Bob", side: 2, connectionStatus: "LeftMatch", disconnectReason: "VoluntaryLeave" }),
        ]}
      />
    );

    expect(screen.getByTestId("abandonment-status-banner")).toHaveTextContent(
      "Both teams have missing players. The match will be cancelled if they do not return."
    );
  });

  it("shows forfeit winner / loser banner and cancelled banner", () => {
    const { rerender } = render(
      <AbandonmentStatusBanner
        isPaused={false}
        completionReason="Forfeit"
        winnerSide="PRO"
        mySide="pro"
        participants={[]}
      />
    );
    expect(screen.getByTestId("abandonment-forfeit-banner")).toHaveTextContent(
      "Your opponent has forfeited the match."
    );

    rerender(
      <AbandonmentStatusBanner
        isPaused={false}
        completionReason="Forfeit"
        winnerSide="PRO"
        mySide="con"
        participants={[]}
      />
    );
    expect(screen.getByTestId("abandonment-forfeit-banner")).toHaveTextContent(
      "Your team has lost due to player abandonment."
    );

    rerender(
      <AbandonmentStatusBanner
        isPaused={false}
        completionReason="CancelledDueToAbandonment"
        participants={[]}
      />
    );
    expect(screen.getByTestId("abandonment-cancelled-banner")).toHaveTextContent(
      "The match has been cancelled due to player abandonment."
    );
  });
});

