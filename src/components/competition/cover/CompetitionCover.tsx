import React, { useState } from "react";
import { coverInitial, resolveImageUrl } from "../../../utils/competitionImage";

type CoverSize = "thumb" | "card" | "banner";

interface Props {
  imageUrl?: string | null;
  title: string;
  /** Sets the letter size of the placeholder. */
  size?: CoverSize;
  /** Shape and size of the frame (aspect ratio, width, radius); 16:9 by default. */
  className?: string;
  /** Above the fold (a page banner): load at once instead of lazily. */
  eager?: boolean;
  /** Inside a <button>: built from spans (phrasing content) instead of divs. */
  inline?: boolean;
}

const LETTER: Record<CoverSize, string> = {
  thumb: "text-(length:--text-headline)",
  card: "text-[40px]",
  banner: "text-[64px] sm:text-[88px]",
};

/**
 * A competition's cover: the image (object-fit cover, lazy), or a soft gradient with the first letter of its name
 * when there is none or it fails to load.
 */
const CompetitionCover: React.FC<Props> = ({ imageUrl, title, size = "card", className = "aspect-video w-full", eager = false, inline = false }) => {
  const Box = inline ? "span" : "div";
  const src = resolveImageUrl(imageUrl);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  // Only the URL that failed falls back: a new image (other ?v=) gets its own chance to load
  const showImage = Boolean(src) && failedSrc !== src;

  return (
    <Box className={`relative block overflow-hidden bg-canvas-secondary ${className}`}>
      {showImage ? (
        <img
          key={src as string}
          src={src as string}
          alt={title}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          data-testid="competition-cover-image"
          onError={() => setFailedSrc(src)}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <Box
          role="img"
          aria-label={title}
          data-testid="competition-cover-placeholder"
          className="absolute inset-0 flex items-center justify-center bg-linear-to-br from-accent-soft via-canvas-secondary to-canvas-secondary"
        >
          {/* Drawn by CSS (content: attr()), so the letter is not a second copy of the name in the text of the page */}
          <span
            aria-hidden="true"
            data-initial={coverInitial(title)}
            data-testid="competition-cover-initial"
            className={`select-none font-semibold leading-none tracking-(--tracking-display) text-accent/70 after:content-[attr(data-initial)] ${LETTER[size]}`}
          />
        </Box>
      )}
    </Box>
  );
};

export default CompetitionCover;
