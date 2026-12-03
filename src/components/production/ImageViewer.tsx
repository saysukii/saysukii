import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useRef } from "react";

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
 * On a phone it's only the image: a swipe steps through, and a tap anywhere puts it away.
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

  // on a phone: a swipe sideways steps through, a tap closes
  const touch = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (event: React.TouchEvent) => {
    const point = event.touches[0];
    touch.current = point ? { x: point.clientX, y: point.clientY } : null;
  };
  const onTouchEnd = (event: React.TouchEvent) => {
    const start = touch.current;
    const point = event.changedTouches[0];
    touch.current = null;
    if (!start || !point) return;
    const dx = point.clientX - start.x;
    const dy = point.clientY - start.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
      step(dx < 0 ? 1 : -1);
    } else if (Math.abs(dx) < 10 && Math.abs(dy) < 10) {
      // a tap, not a scroll: the buttons it lands on still work on a laptop
      if (!(event.target as HTMLElement).closest("button")) onClose();
    }
  };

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
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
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
