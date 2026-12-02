import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect } from "react";

import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";

export type ViewerImage = { id: string; name: string; href: string | null };

/**
 * An image from the production, opened whole: click it in the grid, see all of it here. With more
 * than one, the arrows (and the arrow keys) step through them; a click outside or the x closes it.
 */
export function ImageViewer({
  images,
  at,
  onAt,
  onClose,
}: {
  images: ViewerImage[];
  /** which image is open, or null when none is */
  at: number | null;
  onAt: (next: number) => void;
  onClose: () => void;
}) {
  const image = at == null ? null : (images[at] ?? null);
  const many = images.length > 1;

  function step(by: number) {
    if (at == null || !many) return;
    onAt((at + by + images.length) % images.length);
  }

  // the arrow keys step through, like flipping pages
  useEffect(() => {
    if (!image || !many) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") step(1);
      if (event.key === "ArrowLeft") step(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // the step follows the image open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [image, many, at]);

  return (
    <Dialog open={Boolean(image)} onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent
        overlayClassName="studio-task-veil"
        className="studio-image-viewer"
        hideClose
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <DialogTitle className="sr-only">{image?.name ?? "image"}</DialogTitle>
        <DialogDescription className="sr-only">the whole image.</DialogDescription>
        <DialogClose className="studio-image-viewer-close" aria-label="Close">
          <X aria-hidden="true" strokeWidth={1.5} />
        </DialogClose>
        {image?.href ? (
          <img src={image.href} alt={image.name} />
        ) : (
          <p className="studio-prod-muted">this image didn&apos;t open. try again in a moment.</p>
        )}
        {many ? (
          <>
            <button
              type="button"
              className="studio-image-viewer-step is-back"
              aria-label="previous image"
              onClick={() => step(-1)}
            >
              <ChevronLeft aria-hidden="true" strokeWidth={1.5} />
            </button>
            <button
              type="button"
              className="studio-image-viewer-step is-next"
              aria-label="next image"
              onClick={() => step(1)}
            >
              <ChevronRight aria-hidden="true" strokeWidth={1.5} />
            </button>
            <p className="studio-image-viewer-count">
              {(at ?? 0) + 1} of {images.length}
            </p>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
