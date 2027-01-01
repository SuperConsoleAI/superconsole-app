/**
 * TerminalView — Multi-pane split terminal layout
 *
 * Architecture: ALL TerminalPane instances are rendered at the same React tree
 * level (flat siblings inside one `position:relative` container). Their sizes
 * and positions are expressed as CSS percentages computed from the layout tree.
 *
 * This means splitting or closing a pane never unmounts/remounts existing
 * TerminalPane components — their sessionIds stay stable, so the CLI running
 * inside them is never disrupted.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type SessionInfo, type SessionTab, type Workspace } from "@/lib/api";
import { TerminalPane } from "./TerminalPane";
import { useWorkspaces } from "@/lib/workspace-context";

interface TerminalViewProps {
  workspace: Workspace;
  tab: SessionTab;
  visible: boolean;
  onSessionState: (sessionId: string, live: boolean) => void;
  onSessionInfo: (sessionId: string, info: SessionInfo) => void;
  onOpenFiles: () => void;
}

// ─── Layout tree ───────────────────────────────────────────────────────────────

type PaneNode = { type: "pane"; id: string };
type SplitNode = {
  type: "split";
  id: string;
  direction: "horizontal" | "vertical";
  children: [LayoutNode, LayoutNode];
  ratio: number; // fraction for children[0]
};
type LayoutNode = PaneNode | SplitNode;

// ─── Rect helpers ──────────────────────────────────────────────────────────────

interface PaneRect {
  id: string;
  left: number;   // percentage 0-100
  top: number;
  width: number;
  height: number;
}

interface ResizerInfo {
  splitId: string;
  direction: "horizontal" | "vertical";
  // Position of the resizer bar (percentage)
  left: number;
  top: number;
  width: number;
  height: number;
}

function computeRects(
  node: LayoutNode,
  x: number,
  y: number,
  w: number,
  h: number,
): PaneRect[] {
  if (node.type === "pane") return [{ id: node.id, left: x, top: y, width: w, height: h }];
  if (node.direction === "horizontal") {
    const lw = w * node.ratio;
    return [
      ...computeRects(node.children[0], x, y, lw, h),
      ...computeRects(node.children[1], x + lw, y, w - lw, h),
    ];
  }
  const th = h * node.ratio;
  return [
    ...computeRects(node.children[0], x, y, w, th),
    ...computeRects(node.children[1], x, y + th, w, h - th),
  ];
}

function computeResizers(
  node: LayoutNode,
  x: number,
  y: number,
  w: number,
  h: number,
): ResizerInfo[] {
  if (node.type === "pane") return [];
  const out: ResizerInfo[] = [];
  if (node.direction === "horizontal") {
    const lw = w * node.ratio;
    out.push({ splitId: node.id, direction: "horizontal", left: x + lw - 0.3, top: y, width: 0.6, height: h });
    out.push(...computeResizers(node.children[0], x, y, lw, h));
    out.push(...computeResizers(node.children[1], x + lw, y, w - lw, h));
  } else {
    const th = h * node.ratio;
    out.push({ splitId: node.id, direction: "vertical", left: x, top: y + th - 0.3, width: w, height: 0.6 });
    out.push(...computeResizers(node.children[0], x, y, w, th));
    out.push(...computeResizers(node.children[1], x, y + th, w, h - th));
  }
  return out;
}

// ─── Resizer bar ───────────────────────────────────────────────────────────────

function ResizerBar({
  info,
  containerRef,
  onDelta,
}: {
  info: ResizerInfo;
  containerRef: React.RefObject<HTMLDivElement | null>;
  onDelta: (splitId: string, delta: number) => void;
}) {
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!dragging) return;
    const move = (e: MouseEvent) => {
      const total = info.direction === "horizontal"
        ? (containerRef.current?.clientWidth ?? 1)
        : (containerRef.current?.clientHeight ?? 1);
      const px = info.direction === "horizontal" ? e.movementX : e.movementY;
      onDelta(info.splitId, px / total);
    };
    const up = () => setDragging(false);
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
    return () => { window.removeEventListener("mousemove", move); window.removeEventListener("mouseup", up); };
  }, [dragging, info, containerRef, onDelta]);

  return (
    <div
      className={`absolute z-20 select-none transition-colors bg-border hover:bg-primary/60 ${
        info.direction === "horizontal" ? "cursor-col-resize" : "cursor-row-resize"
      }`}
      style={{
        left: `${info.left}%`,
        top: `${info.top}%`,
        width: `${info.width}%`,
        height: `${info.height}%`,
      }}
      onMouseDown={() => setDragging(true)}
    />
  );
}

// ─── Main component ────────────────────────────────────────────────────────────

export function TerminalView({
  workspace,
  tab,
  visible,
  onSessionState,
  onSessionInfo,
  onOpenFiles,
}: TerminalViewProps) {
  const { setTabState } = useWorkspaces();
  const containerRef = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<LayoutNode>({ type: "pane", id: tab.id });

  // ── Layout mutations ──────────────────────────────────────────────────────

  const splitPane = useCallback((nodeId: string, direction: "horizontal" | "vertical") => {
    setLayout((prev) => {
      const clone = structuredClone(prev) as LayoutNode;
      const visit = (n: LayoutNode): boolean => {
        if (n.type === "pane") {
          if (n.id !== nodeId) return false;
          const newId = crypto.randomUUID();
          Object.assign(n, {
            type: "split",
            id: crypto.randomUUID(),
            direction,
            ratio: 0.5,
            children: [{ type: "pane", id: nodeId }, { type: "pane", id: newId }],
          });
          return true;
        }
        return visit(n.children[0]) || visit(n.children[1]);
      };
      visit(clone);
      return clone;
    });
  }, []);

  const closePane = useCallback((nodeId: string) => {
    setLayout((prev) => {
      if (prev.type === "pane") return prev; // can't close the last pane
      const clone = structuredClone(prev) as LayoutNode;
      const remove = (parent: SplitNode): boolean => {
        const [a, b] = parent.children;
        if (a.type === "pane" && a.id === nodeId) { Object.assign(parent, b); return true; }
        if (b.type === "pane" && b.id === nodeId) { Object.assign(parent, a); return true; }
        if (a.type === "split" && remove(a)) return true;
        if (b.type === "split" && remove(b)) return true;
        return false;
      };
      remove(clone as SplitNode);
      return clone;
    });
  }, []);

  const adjustRatio = useCallback((splitId: string, delta: number) => {
    setLayout((prev) => {
      const clone = structuredClone(prev) as LayoutNode;
      const visit = (n: LayoutNode): boolean => {
        if (n.type === "split") {
          if (n.id === splitId) {
            n.ratio = Math.max(0.1, Math.min(0.9, n.ratio + delta));
            return true;
          }
          return visit(n.children[0]) || visit(n.children[1]);
        }
        return false;
      };
      visit(clone);
      return clone;
    });
  }, []);

  // ── Derived layout ────────────────────────────────────────────────────────

  const paneRects = useMemo(() => computeRects(layout, 0, 0, 100, 100), [layout]);
  const resizerInfos = useMemo(() => computeResizers(layout, 0, 0, 100, 100), [layout]);
  const isOnlyPane = paneRects.length === 1;

  // Smart split direction: split along the longer axis of the pane being split
  const getSplitDir = useCallback((paneId: string): "horizontal" | "vertical" => {
    const rect = paneRects.find((r) => r.id === paneId);
    if (!rect || !containerRef.current) return "horizontal";
    const cw = containerRef.current.clientWidth;
    const ch = containerRef.current.clientHeight;
    const pw = (rect.width / 100) * cw;
    const ph = (rect.height / 100) * ch;
    return pw >= ph ? "horizontal" : "vertical";
  }, [paneRects]);

  return (
    <div ref={containerRef} className="relative h-full min-h-0 w-full flex-1">

      {/* All TerminalPanes at the SAME React tree level — never remounted on split */}
      {paneRects.map((rect) => (
        <div
          key={rect.id}
          className="absolute overflow-hidden"
          style={{
            left: `${rect.left}%`,
            top: `${rect.top}%`,
            width: `${rect.width}%`,
            height: `${rect.height}%`,
          }}
        >
          <TerminalPane
            workspace={workspace}
            sessionId={rect.id}
            cli={rect.id === tab.id ? tab.cli : "shell"}
            label={rect.id === tab.id ? tab.label : "Shell"}
            tabModel={rect.id === tab.id ? tab.model : undefined}
            tabEffort={rect.id === tab.id ? tab.effort : undefined}
            onModelChange={(m) => {
              if (rect.id === tab.id) setTabState(workspace.id, tab.id, { model: m });
            }}
            onEffortChange={(e) => {
              if (rect.id === tab.id) setTabState(workspace.id, tab.id, { effort: e });
            }}
            initialInput={rect.id === tab.id ? tab.initialInput : undefined}
            resumeId={rect.id === tab.id ? tab.resumeId : undefined}
            worktreePath={rect.id === tab.id ? tab.worktreePath : undefined}
            visible={visible}
            onSessionState={onSessionState}
            onSessionInfo={onSessionInfo}
            onOpenFiles={onOpenFiles}
            suggestedSplitDir={getSplitDir(rect.id)}
            onSplit={() => splitPane(rect.id, getSplitDir(rect.id))}
            onClose={() => closePane(rect.id)}
            isOnlyPane={isOnlyPane}
          />
        </div>
      ))}

      {/* Resizer bars — rendered above panes */}
      {resizerInfos.map((info) => (
        <ResizerBar
          key={info.splitId}
          info={info}
          containerRef={containerRef}
          onDelta={adjustRatio}
        />
      ))}
    </div>
  );
}
