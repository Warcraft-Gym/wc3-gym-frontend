"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

/** The quiet "Result" line with its "Show result" button, so a reader who came for something else is not told
 *  the result. With `result` the click puts that line of text in the button's place; with `onShow` the caller
 *  shows the result itself. `reveal` names whose result it is. */
export function SealedResult({ reveal, result, onShow, className }: { reveal: string; result?: string; onShow?: () => void; className?: string }) {
  const [shown, setShown] = useState(false);
  const text = useRef<HTMLSpanElement>(null);
  // the button leaves with the click, so the focus moves onto the result it showed
  useEffect(() => {
    if (shown) text.current?.focus();
  }, [shown]);
  return (
    <div className={className ?? "flex flex-wrap items-center gap-x-2 gap-y-1"}>
      <span className="text-muted-foreground">Result</span>
      {shown ? (
        <span ref={text} tabIndex={-1} className="tnum">
          {result}
        </span>
      ) : (
        <Button variant="outline" size="xs" aria-label={reveal} onClick={() => (onShow ? onShow() : setShown(true))}>
          Show result
        </Button>
      )}
    </div>
  );
}

export default SealedResult;
