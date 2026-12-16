import { useLayoutEffect, useRef, type TextareaHTMLAttributes } from "react";

import { cn } from "@/lib/utils";

/**
 * A text box that starts one line tall and grows a line at a time as it's typed in, so it never
 * scrolls inside: the statement of work's order and logistics.
 */
export function GrowBox({
  className,
  value,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const box = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const node = box.current;
    if (!node) return;
    node.style.height = "auto";
    node.style.height = `${node.scrollHeight}px`;
  }, [value]);
  return (
    <textarea
      ref={box}
      rows={1}
      value={value}
      className={cn("studio-grow-box", className)}
      {...props}
    />
  );
}
