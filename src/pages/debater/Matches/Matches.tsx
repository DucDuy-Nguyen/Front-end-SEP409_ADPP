import React, { useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { Globe, Swords, Users } from "lucide-react";
import PublicDebateRooms from "../PublicRooms/PublicDebateRooms";
import Debate1v1 from "../Debate1v1/Debate1v1";
import Debate2v2Lobby from "../Debate2v2/Debate2v2Lobby";
import { MATCH_TABS, type MatchTab, parseMatchTab } from "../../../constants/matchesRoutes";

const TAB_META: Record<MatchTab, { label: string; icon: React.ElementType }> = {
  rooms: { label: "Danh sách trận", icon: Globe },
  "1v1": { label: "1 vs 1", icon: Swords },
  "2v2": { label: "2 vs 2", icon: Users },
};

/** Player-vs-player in one place: the open rooms, 1 vs 1 and 2 vs 2 (?tab=rooms|1v1|2v2). */
const Matches: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const tab = parseMatchTab(params.get("tab"));
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const rawTab = params.get("tab");

  // A missing or unknown ?tab= is written back as the tab actually shown
  useEffect(() => {
    if (rawTab === tab) return;
    setParams(
      (prev) => {
        const p = new URLSearchParams(prev);
        p.set("tab", tab);
        return p;
      },
      { replace: true }
    );
  }, [rawTab, tab, setParams]);

  const select = (next: MatchTab, focus = false) => {
    setParams(
      (prev) => {
        const p = new URLSearchParams(prev);
        p.set("tab", next);
        return p;
      },
      { replace: true }
    );
    if (focus) tabRefs.current[next]?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent, index: number) => {
    const last = MATCH_TABS.length - 1;
    const to =
      e.key === "ArrowRight" ? (index === last ? 0 : index + 1)
      : e.key === "ArrowLeft" ? (index === 0 ? last : index - 1)
      : e.key === "Home" ? 0
      : e.key === "End" ? last
      : null;
    if (to === null) return;
    e.preventDefault();
    select(MATCH_TABS[to], true);
  };

  return (
    <div className="space-y-(--s-5)">
      <div className="mx-auto flex max-w-6xl justify-center sm:justify-start">
        <div
          role="tablist"
          aria-label="Thi đấu trực tuyến"
          className="inline-flex max-w-full gap-1 overflow-x-auto rounded-ap-pill bg-canvas-secondary p-1"
        >
          {MATCH_TABS.map((id, index) => {
            const { label, icon: Icon } = TAB_META[id];
            const active = tab === id;
            return (
              <button
                key={id}
                ref={(el) => {
                  tabRefs.current[id] = el;
                }}
                id={`matches-tab-${id}`}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls="matches-panel"
                tabIndex={active ? 0 : -1}
                onClick={() => select(id)}
                onKeyDown={(e) => onKeyDown(e, index)}
                className={`inline-flex min-h-11 cursor-pointer items-center gap-(--s-2) whitespace-nowrap rounded-ap-pill px-(--s-5) text-(length:--text-callout) font-medium transition-colors duration-(--t-fast) focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 ${
                  active ? "bg-elevated text-label shadow-ap-sm" : "text-label-secondary hover:text-label"
                }`}
              >
                <Icon size={16} aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Only the open tab is mounted: each one connects to its own live updates */}
      <div id="matches-panel" role="tabpanel" aria-labelledby={`matches-tab-${tab}`}>
        {tab === "rooms" && <PublicDebateRooms />}
        {tab === "1v1" && <Debate1v1 />}
        {tab === "2v2" && <Debate2v2Lobby />}
      </div>
    </div>
  );
};

export default Matches;
