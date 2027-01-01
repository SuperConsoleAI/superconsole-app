import { useMemo, useState, useEffect } from "react";
import { Laptop, Smartphone, Server, QrCode, Radio, Plus, RefreshCw, ArrowRight } from "lucide-react";
import { type Device } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useAppleSheetDrag, SheetGrabHandle } from "./MobileBottomSheet";

interface MobileEnvironmentsSheetProps {
  isOpen: boolean;
  onClose: () => void;
  devices: Device[];
  activeDeviceId?: string;
  onSelectDevice?: (device: Device) => void;
  onScanQrCode?: () => void;
  onPairHost?: (hostUrl: string) => Promise<boolean>;
  detectedHostIp?: string;
}

export function MobileEnvironmentsSheet({
  isOpen,
  onClose,
  devices,
  activeDeviceId,
  onSelectDevice,
  onScanQrCode,
  onPairHost,
  detectedHostIp,
}: MobileEnvironmentsSheetProps) {
  const { toggleExpanded, handleProps, sheetStyle } = useAppleSheetDrag({
    onClose,
    compactHeight: "65vh",
    expandedHeight: "88vh",
  });

  const [showPairModal, setShowPairModal] = useState(false);
  const defaultHost = detectedHostIp
    ? `http://${detectedHostIp}:1420`
    : typeof window !== "undefined" && window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1" && window.location.hostname !== "tauri.localhost"
      ? `${window.location.protocol}//${window.location.host}`
      : "";
  const [pairUrl, setPairUrl] = useState(defaultHost);
  const [pairing, setPairing] = useState(false);
  const [pairStatus, setPairStatus] = useState<string | null>(null);

  useEffect(() => {
    if (detectedHostIp) {
      setPairUrl(`http://${detectedHostIp}:1420`);
    }
  }, [detectedHostIp]);

  const nameCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const d of devices) {
      counts[d.name] = (counts[d.name] || 0) + 1;
    }
    return counts;
  }, [devices]);

  if (!isOpen) return null;

  const handlePairSubmit = async () => {
    if (!onPairHost || !pairUrl.trim()) return;
    setPairing(true);
    setPairStatus(null);
    try {
      const ok = await onPairHost(pairUrl.trim());
      if (ok) {
        setPairStatus("Connected successfully!");
        setTimeout(() => {
          setShowPairModal(false);
          setPairStatus(null);
        }, 1200);
      } else {
        setPairStatus("Failed to connect. Check IP and port.");
      }
    } catch {
      setPairStatus("Connection error.");
    } finally {
      setPairing(false);
    }
  };

  const getDeviceIcon = (os: string) => {
    const lower = os.toLowerCase();
    if (lower.includes("ios") || lower.includes("android")) {
      return <Smartphone className="h-4 w-4" />;
    }
    if (lower.includes("linux") && !lower.includes("darwin")) {
      return <Server className="h-4 w-4" />;
    }
    return <Laptop className="h-4 w-4" />;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm">
      <div
        style={sheetStyle}
        className="relative z-10 w-[calc(100%-0.5rem)] max-w-lg mx-auto mb-0 rounded-t-3xl rounded-b-none border-t border-x border-b-0 border-border/40 bg-card pb-6 shadow-2xl animate-in slide-in-from-bottom duration-200 text-card-foreground overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Apple Grab Pill Handle line */}
        <SheetGrabHandle handleProps={handleProps} onToggleExpanded={toggleExpanded} />

        <div className="px-2 flex-1 flex flex-col overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between pb-3">
            <div className="flex items-center gap-2">
              <Radio className="h-4 w-4 text-primary animate-pulse" />
              <h3 className="text-sm font-semibold text-foreground">Connected Environments</h3>
            </div>
          </div>

          {/* Environments list */}
          <div className="py-3 space-y-2 max-h-[50vh] overflow-y-auto pr-1">
            {devices.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground text-xs">
                No registered devices found. Pair with your desktop workstation to start.
              </div>
            ) : (
              devices.map((device) => {
                const isSelected = device.id === activeDeviceId;
                const isOnline = device.status === "online" || (device as any).is_online;
                const isCurrent = device.isCurrentMachine || (device as any).is_current_machine;

                return (
                  <div
                    key={device.id}
                    onClick={() => onSelectDevice?.(device)}
                    className={cn(
                      "flex items-center justify-between p-3.5 rounded-2xl border transition-all cursor-pointer",
                      isSelected
                        ? "bg-accent/70 border-primary shadow-xs"
                        : "bg-card/60 border-border hover:bg-accent/40"
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={cn(
                          "h-8 w-8 rounded-xl flex items-center justify-center border",
                          isOnline
                            ? "bg-primary/10 text-primary border-primary/30"
                            : "bg-muted text-muted-foreground border-border"
                        )}
                      >
                        {getDeviceIcon(device.os)}
                      </div>

                      <div>
                        <div className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                          <span className="truncate max-w-[150px]">
                            {(nameCounts[device.name] || 0) > 1
                              ? `${device.name} · ${device.id.slice(-4)}`
                              : device.name}
                          </span>
                          {isCurrent && (
                            <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-primary/15 text-primary font-mono font-medium border border-primary/30">
                              Current
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-muted-foreground font-mono mt-0.5 flex items-center gap-1.5">
                          <span>{device.os}</span>
                          <span>•</span>
                          <span className={isOnline ? "text-primary font-medium" : "text-muted-foreground"}>
                            {isOnline ? "Connected" : "Offline"}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {/* Toggle pill */}
                      <div
                        className={cn(
                          "h-6 w-11 rounded-full p-1 transition-colors relative flex items-center",
                          isSelected ? "bg-primary" : "bg-muted"
                        )}
                      >
                        <div
                          className={cn(
                            "h-4 w-4 rounded-full bg-primary-foreground transition-transform shadow-xs",
                            isSelected ? "translate-x-5" : "translate-x-0"
                          )}
                        />
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Pair New Device Action */}
          <div className="pt-3 border-t border-border flex flex-col gap-2">
            {showPairModal ? (
              <div className="p-3 rounded-2xl border border-primary/40 bg-accent/40 space-y-2.5 animate-in fade-in slide-in-from-bottom-2 duration-150">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <Laptop className="h-3.5 w-3.5 text-primary" />
                    Pair Workstation (Mac Desktop)
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowPairModal(false)}
                    className="text-[11px] text-muted-foreground hover:text-foreground"
                  >
                    Cancel
                  </button>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={pairUrl}
                    onChange={(e) => setPairUrl(e.target.value)}
                    placeholder="e.g. http://192.168.1.15:1420"
                    className="flex-1 px-3 py-1.5 rounded-xl border border-input bg-background font-mono text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                  <button
                    type="button"
                    onClick={handlePairSubmit}
                    disabled={pairing}
                    className="px-3.5 py-1.5 rounded-xl bg-primary text-primary-foreground text-xs font-medium flex items-center gap-1.5 shrink-0 hover:bg-primary/90 disabled:opacity-50"
                  >
                    {pairing ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <ArrowRight className="h-3.5 w-3.5" />}
                    <span>Connect</span>
                  </button>
                </div>

                {pairStatus && (
                  <p className={cn(
                    "text-[11px] font-medium",
                    pairStatus.includes("success") ? "text-emerald-500" : "text-destructive"
                  )}>
                    {pairStatus}
                  </p>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowPairModal(true)}
                  className="flex-1 py-2.5 rounded-xl border border-dashed border-primary/40 hover:border-primary hover:bg-accent/40 text-foreground text-xs font-medium transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5 text-primary" />
                  Pair Host Machine
                </button>

                {onScanQrCode && (
                  <button
                    type="button"
                    onClick={onScanQrCode}
                    className="py-2.5 px-3 rounded-xl border border-input hover:bg-accent text-foreground text-xs font-medium transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <QrCode className="h-3.5 w-3.5 text-primary" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold shadow-md transition-colors cursor-pointer"
                >
                  Done
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
