import { useEffect, useRef } from "react";
import Picker from "@emoji-mart/react";
import data from "@emoji-mart/data";

/**
 * The full emoji picker, shown inline inside a sheet (not in a pop-over), so it
 * scrolls with the sheet and is never hidden behind the phone keyboard.
 * Opening it closes the keyboard; search stays available but isn't focused.
 */
export function EmojiPanel({
  onPick,
  onClear,
  clearLabel = "Remove emoji",
  testId = "emoji-panel",
}: {
  onPick: (emoji: string) => void;
  onClear?: () => void;
  clearLabel?: string;
  testId?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // The sheet's scroll lock can't see inside the picker (it lives in a shadow
    // root) and would cancel every swipe; keep those events to the picker.
    const el = ref.current;
    const stop = (e: Event) => e.stopPropagation();
    el?.addEventListener("touchmove", stop);
    el?.addEventListener("wheel", stop);
    return () => {
      el?.removeEventListener("touchmove", stop);
      el?.removeEventListener("wheel", stop);
    };
  }, []);
  useEffect(() => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    // Bring the whole panel into view once the keyboard has gone.
    const t = setTimeout(() => ref.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 250);
    return () => clearTimeout(t);
  }, []);
  return (
    <div ref={ref} className="emoji-panel overflow-hidden rounded-2xl ring-1 ring-border" data-testid={testId}>
      <Picker
        data={data}
        onEmojiSelect={(e: { native: string }) => onPick(e.native)}
        theme="auto"
        previewPosition="none"
        skinTonePosition="none"
        navPosition="bottom"
        dynamicWidth
        autoFocus={false}
      />
      {onClear && (
        <button type="button" onClick={onClear} className="w-full border-t py-3 text-sm font-medium text-muted-foreground" data-testid={`${testId}-clear`}>
          {clearLabel}
        </button>
      )}
    </div>
  );
}
