import React from "react";
import { AlertCircle } from "lucide-react";

/** An error shown inside the open dialog or sheet, above its buttons. */
const DialogError: React.FC<{ message: string; action?: React.ReactNode }> = ({ message, action }) =>
  message ? (
    <div role="alert" className="flex flex-wrap items-start gap-(--s-2) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout) text-label">
      <AlertCircle size={16} className="mt-0.5 shrink-0 text-ap-danger" aria-hidden="true" />
      <span className="min-w-0 flex-1">{message}</span>
      {action}
    </div>
  ) : null;

export default DialogError;
