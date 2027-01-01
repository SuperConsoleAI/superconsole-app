import React, { useState, useRef, useCallback, useEffect } from "react";
import { cn } from "@/lib/utils";

export type SheetDetent = "half" | "full";

export interface UseAppleSheetDragOptions {
  onClose: () => void;
  defaultPosition?: SheetDetent;
  halfHeight?: string; // e.g. "54vh"
  fullHeight?: string; // e.g. "90vh"
  // Backwards compatibility aliases
  defaultExpanded?: boolean;
  compactHeight?: string;
  expandedHeight?: string;
}

export function useAppleSheetDrag({
  onClose,
  defaultPosition,
  halfHeight = "54vh",
  fullHeight = "90vh",
  defaultExpanded,
  compactHeight,
  expandedHeight,
}: UseAppleSheetDragOptions) {
  // Resolve heights and initial detent with fallback to legacy props
  const effectiveHalfHeight = compactHeight || halfHeight;
  const effectiveFullHeight = expandedHeight || fullHeight;

  const initialDetent: SheetDetent =
    defaultPosition ?? (defaultExpanded ? "full" : "half");

  const [detent, setDetent] = useState<SheetDetent>(initialDetent);
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const startYRef = useRef(0);
  const currentDragYRef = useRef(0);
  const startTimeRef = useRef(0);
  const detentRef = useRef<SheetDetent>(detent);

  useEffect(() => {
    detentRef.current = detent;
  }, [detent]);

  const toggleExpanded = useCallback(() => {
    setDetent((prev) => (prev === "half" ? "full" : "half"));
  }, []);

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    setIsDragging(true);
    startYRef.current = e.clientY;
    currentDragYRef.current = 0;
    startTimeRef.current = Date.now();
    try {
      (e.target as HTMLElement)?.setPointerCapture?.(e.pointerId);
    } catch {}
  }, []);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!isDragging) return;
      const deltaY = e.clientY - startYRef.current;
      currentDragYRef.current = deltaY;

      // Apply subtle damping if dragging up past full detent
      if (detentRef.current === "full" && deltaY < 0) {
        setDragY(deltaY * 0.25);
      } else {
        setDragY(deltaY);
      }
    },
    [isDragging]
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent) => {
      if (!isDragging) return;
      setIsDragging(false);
      try {
        (e.target as HTMLElement)?.releasePointerCapture?.(e.pointerId);
      } catch {}

      const deltaY = currentDragYRef.current;
      const deltaTime = Date.now() - startTimeRef.current;
      const velocity = deltaTime > 0 ? deltaY / deltaTime : 0;

      // Always reset drag visual offset
      setDragY(0);

      // 1. Subtle tap without dragging toggles between half & full
      if (Math.abs(deltaY) < 6) {
        toggleExpanded();
        return;
      }

      const currentDetent = detentRef.current;

      if (currentDetent === "half") {
        // Dragged up from half -> snap to full
        if (deltaY < -40 || (deltaY < -15 && velocity < -0.35)) {
          setDetent("full");
          return;
        }

        // Dragged down from half -> dismiss sheet
        if (deltaY > 70 || (deltaY > 25 && velocity > 0.5)) {
          onClose();
          return;
        }

        // Otherwise stay at half
        setDetent("half");
      } else {
        // Currently at full detent
        // Dragged far down or quick flick -> dismiss sheet
        if (deltaY > 220 || (deltaY > 100 && velocity > 0.8)) {
          onClose();
          return;
        }

        // Dragged down moderately from full -> snap down to half
        if (deltaY > 45 || (deltaY > 20 && velocity > 0.35)) {
          setDetent("half");
          return;
        }

        // Otherwise stay at full
        setDetent("full");
      }
    },
    [isDragging, onClose, toggleExpanded]
  );

  // Touch event fallbacks
  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    setIsDragging(true);
    startYRef.current = e.touches[0].clientY;
    currentDragYRef.current = 0;
    startTimeRef.current = Date.now();
  }, []);

  const handleTouchMove = useCallback(
    (e: React.TouchEvent) => {
      if (!isDragging || e.touches.length !== 1) return;
      const deltaY = e.touches[0].clientY - startYRef.current;
      currentDragYRef.current = deltaY;
      if (detentRef.current === "full" && deltaY < 0) {
        setDragY(deltaY * 0.25);
      } else {
        setDragY(deltaY);
      }
    },
    [isDragging]
  );

  const handleTouchEnd = useCallback(() => {
    if (!isDragging) return;
    setIsDragging(false);
    const deltaY = currentDragYRef.current;
    const deltaTime = Date.now() - startTimeRef.current;
    const velocity = deltaTime > 0 ? deltaY / deltaTime : 0;

    setDragY(0);

    if (Math.abs(deltaY) < 6) {
      toggleExpanded();
      return;
    }

    const currentDetent = detentRef.current;
    if (currentDetent === "half") {
      if (deltaY < -40 || (deltaY < -15 && velocity < -0.35)) {
        setDetent("full");
        return;
      }
      if (deltaY > 70 || (deltaY > 25 && velocity > 0.5)) {
        onClose();
        return;
      }
      setDetent("half");
    } else {
      if (deltaY > 220 || (deltaY > 100 && velocity > 0.8)) {
        onClose();
        return;
      }
      if (deltaY > 45 || (deltaY > 20 && velocity > 0.35)) {
        setDetent("half");
        return;
      }
      setDetent("full");
    }
  }, [isDragging, onClose, toggleExpanded]);

  const handleProps = {
    onPointerDown: handlePointerDown,
    onPointerMove: handlePointerMove,
    onPointerUp: handlePointerUp,
    onPointerCancel: handlePointerUp,
    onTouchStart: handleTouchStart,
    onTouchMove: handleTouchMove,
    onTouchEnd: handleTouchEnd,
  };

  const currentHeight =
    detent === "full" ? effectiveFullHeight : effectiveHalfHeight;
  const isExpanded = detent === "full";

  const sheetStyle: React.CSSProperties = {
    height: currentHeight,
    maxHeight: "92vh",
    transform:
      dragY !== 0 ? `translate3d(0, ${dragY}px, 0)` : undefined,
    transition: isDragging
      ? "none"
      : "transform 0.32s cubic-bezier(0.32, 0.72, 0, 1), height 0.32s cubic-bezier(0.32, 0.72, 0, 1)",
  };

  return {
    detent,
    setDetent,
    isExpanded,
    setIsExpanded: (exp: boolean) => setDetent(exp ? "full" : "half"),
    toggleExpanded,
    isDragging,
    dragY,
    handleProps,
    sheetStyle,
  };
}

export interface SheetGrabHandleProps {
  handleProps: React.DOMAttributes<HTMLDivElement>;
  onToggleExpanded?: () => void;
  className?: string;
  pillClassName?: string;
}

export function SheetGrabHandle({
  handleProps,
  onToggleExpanded,
  className,
  pillClassName,
}: SheetGrabHandleProps) {
  return (
    <div
      {...handleProps}
      onClick={() => {
        onToggleExpanded?.();
      }}
      className={cn(
        "w-full pt-2 pb-2.5 flex items-center justify-center cursor-grab active:cursor-grabbing touch-none select-none shrink-0 group",
        className
      )}
      title="Drag up for full, down for half or close, or tap to resize"
    >
      <div
        className={cn(
          "w-12 h-1 rounded-full bg-muted-foreground/35 group-hover:bg-muted-foreground/50 active:bg-muted-foreground/70 transition-colors shadow-2xs",
          pillClassName
        )}
      />
    </div>
  );
}

export interface MobileBottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  children:
    | React.ReactNode
    | ((props: {
        isExpanded: boolean;
        detent: SheetDetent;
        toggleExpanded: () => void;
      }) => React.ReactNode);
  className?: string;
  contentClassName?: string;
  halfHeight?: string;
  fullHeight?: string;
  compactHeight?: string;
  expandedHeight?: string;
  defaultPosition?: SheetDetent;
  defaultExpanded?: boolean;
}

export function MobileBottomSheet({
  isOpen,
  onClose,
  children,
  className,
  contentClassName,
  halfHeight = "54vh",
  fullHeight = "90vh",
  compactHeight,
  expandedHeight,
  defaultPosition,
  defaultExpanded = false,
}: MobileBottomSheetProps) {
  const { detent, isExpanded, toggleExpanded, handleProps, sheetStyle } =
    useAppleSheetDrag({
      onClose,
      halfHeight,
      fullHeight,
      compactHeight,
      expandedHeight,
      defaultPosition,
      defaultExpanded,
    });

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end items-center bg-black/60 backdrop-blur-xs select-none animate-in fade-in duration-200">
      {/* Backdrop */}
      <div className="fixed inset-0" onClick={onClose} />

      {/* Sheet Container: 0.25rem left/right margin, flush at bottom with top radius */}
      <div
        style={sheetStyle}
        onClick={(e) => e.stopPropagation()}
        className={cn(
          "relative z-10 w-[calc(100%-0.5rem)] max-w-lg mx-auto mb-0 rounded-t-3xl rounded-b-none border-t border-x border-b-0 border-border/40 bg-card flex flex-col text-card-foreground pb-6 shadow-2xl overflow-hidden",
          className
        )}
      >
        {/* Apple Pill Grab Line (Resize & move up/down) */}
        <SheetGrabHandle
          handleProps={handleProps}
          onToggleExpanded={toggleExpanded}
        />

        {/* Inner Content: 0.5rem inner padding (px-2) */}
        <div
          className={cn(
            "px-2 flex-1 flex flex-col min-h-0 overflow-hidden",
            contentClassName
          )}
        >
          {typeof children === "function"
            ? children({ isExpanded, detent, toggleExpanded })
            : children}
        </div>
      </div>
    </div>
  );
}
