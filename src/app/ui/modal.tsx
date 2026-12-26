import {
  useEffect,
  useRef,
  type PointerEvent,
  type ReactNode,
} from "react";
import { X } from "lucide-react";
import { phoneQuery } from "./use-phone";

const phone = () => window.matchMedia(phoneQuery).matches;

/**
 * On a phone a dialog is a panel at the bottom of the screen. These handlers
 * go on its heading: a swipe down closes it, as the close button does.
 */
export function useSheetDrag(close: () => void) {
  const start = useRef<{ y: number; at: number }>(undefined);
  const move = (event: PointerEvent<HTMLElement>, y: number) => {
    const dialog = event.currentTarget.closest("dialog");
    if (dialog) dialog.style.translate = y > 0 ? "0 " + y + "px" : "";
    return dialog;
  };
  return {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      if (!phone() || (event.target as Element).closest("button, a, input"))
        return;
      start.current = { y: event.clientY, at: event.timeStamp };
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      if (start.current) move(event, event.clientY - start.current.y);
    },
    onPointerUp(event: PointerEvent<HTMLElement>) {
      if (!start.current) return;
      const { y, at } = start.current;
      start.current = undefined;
      const by = event.clientY - y;
      const fast = by > 24 && by / (event.timeStamp - at) > 0.5;
      if (by < 100 && !fast) return void move(event, 0);
      const dialog = event.currentTarget.closest("dialog");
      close();
      // A panel that cannot close now goes back to its place.
      window.setTimeout(() => {
        if (dialog?.isConnected) dialog.style.translate = "";
      }, 300);
    },
    onPointerCancel(event: PointerEvent<HTMLElement>) {
      start.current = undefined;
      move(event, 0);
    },
  };
}

export function Modal({
  title,
  children,
  close,
  wide,
  className,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  /** For a table or other wide content. */
  wide?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const drag = useSheetDrag(close);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    dialog.querySelector<HTMLElement>("[data-focus]")?.focus();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={
        "workspace-dialog" +
        (wide ? " wide" : "") +
        (className ? " " + className : "")
      }
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        // On a phone, a tap on the page above the panel closes it.
        if (
          event.target === event.currentTarget &&
          phone() &&
          event.clientY < event.currentTarget.getBoundingClientRect().top
        )
          close();
      }}
    >
      <div className="heading" {...drag}>
        <h2>{title}</h2>
        <button className="icon" aria-label="Close" onClick={close}>
          <X size={18} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
