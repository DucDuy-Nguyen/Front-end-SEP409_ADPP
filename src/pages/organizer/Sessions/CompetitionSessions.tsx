import React from "react";
import { Link, useParams } from "react-router-dom";
import { ChevronLeft } from "lucide-react";
import SessionsBoard from "./SessionsBoard";

/** /organizer/competitions/:id/sessions: open to every signed-in user, the API answers 403 to non-staff. */
const CompetitionSessions: React.FC = () => {
  const { id = "" } = useParams<{ id: string }>();
  return (
    <div className="mx-auto max-w-6xl space-y-(--s-5) pb-(--s-8) pt-(--s-4)">
      <Link
        to={`/organizer/competitions/${id}`}
        className="inline-flex min-h-9 items-center gap-1 text-(length:--text-callout) text-accent hover:underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
      >
        <ChevronLeft size={16} aria-hidden="true" /> Về trang giải
      </Link>
      <SessionsBoard competitionId={id} />
    </div>
  );
};

export default CompetitionSessions;
