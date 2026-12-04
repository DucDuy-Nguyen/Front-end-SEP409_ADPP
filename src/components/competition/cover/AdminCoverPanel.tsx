import React, { useState } from "react";
import { AlertCircle, ImageOff, Loader2 } from "lucide-react";
import competitionApi from "../../../api/competitionApi";
import CompetitionCover from "./CompetitionCover";
import { coverErrorMessage } from "../../../utils/competitionImage";
import { dangerBtn, secondaryBtn } from "../../../pages/organizer/shared/organizerUi";

interface Props {
  competitionId: number;
  title: string;
  imageUrl?: string | null;
  /** After the image was removed (imageUrl is null from then on). */
  onRemoved: () => void;
}

/** Admin: the competition's cover, with "Gỡ ảnh" (DELETE) for an unsuitable image. */
const AdminCoverPanel: React.FC<Props> = ({ competitionId, title, imageUrl, onRemoved }) => {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const remove = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await competitionApi.deleteImage(competitionId);
      if (res?.success) {
        setConfirming(false);
        onRemoved();
      } else {
        setError(res?.message || "Không gỡ được ảnh bìa.");
      }
    } catch (err) {
      setError(coverErrorMessage(err, "Không gỡ được ảnh bìa."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-(--s-3)" data-testid="admin-cover-panel">
      <CompetitionCover imageUrl={imageUrl} title={title} size="banner" eager className="aspect-video w-full rounded-ap-xl shadow-ap-sm sm:aspect-[21/9]" />
      {imageUrl && (
        confirming ? (
          <div role="group" aria-label="Xác nhận gỡ ảnh bìa" className="flex flex-wrap items-center gap-(--s-2) rounded-ap-md bg-canvas-secondary p-(--s-3)">
            <p className="mr-auto text-(length:--text-callout)">Gỡ ảnh bìa này vì không phù hợp? Ban tổ chức có thể tải ảnh khác.</p>
            <button type="button" className={secondaryBtn} onClick={() => setConfirming(false)} disabled={busy}>
              Huỷ
            </button>
            <button type="button" className={dangerBtn} onClick={() => void remove()} disabled={busy} autoFocus>
              {busy ? <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <ImageOff size={16} aria-hidden="true" />}
              Gỡ ảnh
            </button>
          </div>
        ) : (
          <button type="button" className={dangerBtn} onClick={() => setConfirming(true)}>
            <ImageOff size={16} aria-hidden="true" />
            Gỡ ảnh
          </button>
        )
      )}
      {error && (
        <div role="alert" className="flex items-center gap-(--s-2) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout)">
          <AlertCircle size={16} className="shrink-0 text-ap-danger" aria-hidden="true" />
          {error}
        </div>
      )}
    </div>
  );
};

export default AdminCoverPanel;
