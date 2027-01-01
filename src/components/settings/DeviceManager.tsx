import { useEffect, useState, useCallback, useMemo } from "react";
import {
  api,
  type ApiTokenCreated,
  type ApiTokenRecord,
  type Device,
  type RemoteGatewayInfo,
  type RemoteHostConfig,
  getActiveRemoteHost,
  setActiveRemoteHost,
} from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Laptop,
  RefreshCw,
  Copy,
  Check,
  PowerOff,
  Signal,
  HardDrive,
  Info,
  QrCode,
  Radio,
  Smartphone,
  Unplug,
  KeyRound,
  Network,
  RotateCw,
} from "lucide-react";
import { QRCodeSVG } from "@rc-component/qrcode";
import { SystemResourceMonitor } from "./SystemResourceMonitor";
import { DeviceSyncStatusCard } from "./DeviceSyncStatusCard";
import { cn } from "@/lib/utils";

function formatLastSeen(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const diffSecs = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (diffSecs < 60) return "Just now";
  if (diffSecs < 3600) return `${Math.floor(diffSecs / 60)}m ago`;
  if (diffSecs < 86400) return `${Math.floor(diffSecs / 3600)}h ago`;
  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}

export function DeviceManager() {
  const { auth, activeCloudOrg } = useAuth();
  const orgId = activeCloudOrg?.id ?? (auth?.orgs && auth.orgs[0]?.id) ?? "org_default";

  // Device list state
  const [devices, setDevices] = useState<Device[]>([]);
  const [currentDeviceId, setCurrentDeviceId] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const nameCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const d of devices) {
      counts[d.name] = (counts[d.name] || 0) + 1;
    }
    return counts;
  }, [devices]);

  // Gateway server state (Host Mode)
  const [gateway, setGateway] = useState<RemoteGatewayInfo | null>(null);
  const [gatewayLoading, setGatewayLoading] = useState(false);
  const [customPort, setCustomPort] = useState<string>("4665");

  // Per-device companion tokens
  const [companionTokens, setCompanionTokens] = useState<ApiTokenRecord[]>([]);
  const [newCompanionName, setNewCompanionName] = useState("");
  const [newCompanionTtl, setNewCompanionTtl] = useState<number>(30);
  const [issuedCompanion, setIssuedCompanion] = useState<ApiTokenCreated | null>(null);
  const [tokenBusy, setTokenBusy] = useState(false);

  // Remote client mode state (Client Mode)
  const [activeRemote, setActiveRemote] = useState<RemoteHostConfig | null>(getActiveRemoteHost());
  const [remoteUrlInput, setRemoteUrlInput] = useState("");
  const [remoteTokenInput, setRemoteTokenInput] = useState("");
  const [connectingRemote, setConnectingRemote] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [connectSuccess, setConnectSuccess] = useState<string | null>(null);

  // Load gateway and devices
  const fetchGatewayInfo = useCallback(async () => {
    try {
      const [info, allTokens] = await Promise.all([
        api.getRemoteGatewayInfo(),
        api.listApiTokens().catch(() => [] as ApiTokenRecord[]),
      ]);
      setGateway(info);
      setCustomPort(info.port.toString());
      setCompanionTokens(
        allTokens.filter((t) => t.name.startsWith("companion_") || !!t.deviceName || !!t.expiresAt),
      );
    } catch (e) {
      console.error("Failed to load remote gateway info:", e);
    }
  }, []);

  const handleIssueCompanionToken = async () => {
    const clean = newCompanionName.trim();
    if (!clean) return;
    setTokenBusy(true);
    try {
      const created = await api.createCompanionToken(clean, newCompanionTtl);
      setIssuedCompanion(created);
      setNewCompanionName("");
      await fetchGatewayInfo();
    } catch (e) {
      console.error("Failed to issue companion token:", e);
    } finally {
      setTokenBusy(false);
    }
  };

  const handleRevokeCompanionToken = async (id: number) => {
    setTokenBusy(true);
    try {
      await api.revokeApiToken(id);
      await fetchGatewayInfo();
    } catch (e) {
      console.error("Failed to revoke companion token:", e);
    } finally {
      setTokenBusy(false);
    }
  };

  const fetchDevicesAndCurrent = useCallback(async () => {
    setLoading(true);
    try {
      const [list, deviceId] = await Promise.all([
        api.listDevices(orgId),
        api.getCurrentDeviceId(),
      ]);
      setDevices(list);
      setCurrentDeviceId(deviceId);
    } catch (e) {
      console.error("Failed to load devices:", e);
    } finally {
      setLoading(false);
    }
  }, [orgId]);

  useEffect(() => {
    fetchDevicesAndCurrent();
    fetchGatewayInfo();
  }, [fetchDevicesAndCurrent, fetchGatewayInfo]);

  // Toggle Gateway
  const handleToggleGateway = async (enable: boolean) => {
    setGatewayLoading(true);
    try {
      const portNum = parseInt(customPort, 10) || 4665;
      const updated = await api.setRemoteGatewayEnabled(enable, portNum, gateway?.allowLan);
      setGateway(updated);
    } catch (e) {
      console.error("Failed to toggle gateway:", e);
    } finally {
      setGatewayLoading(false);
    }
  };

  const handleToggleAllowLan = async (allowLan: boolean) => {
    setGatewayLoading(true);
    try {
      const portNum = parseInt(customPort, 10) || 4665;
      const updated = await api.setRemoteGatewayEnabled(gateway?.isRunning ?? true, portNum, allowLan);
      setGateway(updated);
    } catch (e) {
      console.error("Failed to toggle LAN access:", e);
    } finally {
      setGatewayLoading(false);
    }
  };

  // Regenerate Token
  const handleRegenerateToken = async () => {
    setGatewayLoading(true);
    try {
      const updated = await api.regenerateRemoteToken();
      setGateway(updated);
    } catch (e) {
      console.error("Failed to regenerate token:", e);
    } finally {
      setGatewayLoading(false);
    }
  };

  // Connect as client to remote host
  const handleConnectRemote = async () => {
    setConnectingRemote(true);
    setConnectError(null);
    setConnectSuccess(null);
    try {
      const targetUrl = remoteUrlInput.trim().replace(/\/$/, "");
      const token = remoteTokenInput.trim();
      if (!targetUrl) {
        setConnectError("Host URL is required");
        setConnectingRemote(false);
        return;
      }

      let hostname = "Remote SuperConsole Host";
      let machineId = "";
      try {
        const res = await api.testRemoteHostConnection(targetUrl, token);
        if (res && res.ok) {
          hostname = res.hostname || hostname;
          machineId = res.machineId || "";
        }
      } catch (testErr) {
        console.warn("Handshake test note:", testErr);
      }

      try {
        await api.syncToRemote(targetUrl, token);
      } catch (syncErr) {
        console.warn("syncToRemote note:", syncErr);
      }

      const config: RemoteHostConfig = {
        url: targetUrl,
        token,
        hostname,
        machineId,
        connectedAt: new Date().toISOString(),
      };
      setActiveRemoteHost(config);
      setActiveRemote(config);
      setConnectSuccess(`Connected to ${config.hostname} successfully!`);
      await fetchDevicesAndCurrent();
    } catch (e: any) {
      setConnectError(e?.toString() || "Failed to reach remote host");
    } finally {
      setConnectingRemote(false);
    }
  };

  const handleDisconnectRemote = () => {
    setActiveRemoteHost(null);
    setActiveRemote(null);
    setConnectSuccess(null);
    setConnectError(null);
  };

  const handleManualHeartbeat = async () => {
    setLoading(true);
    try {
      await api.heartbeatDevice(orgId);
      await fetchDevicesAndCurrent();
    } catch (e) {
      console.error("Failed to send heartbeat:", e);
    } finally {
      setLoading(false);
    }
  };

  const handleSetOffline = async () => {
    setLoading(true);
    try {
      await api.setDeviceOffline();
      await fetchDevicesAndCurrent();
    } catch (e) {
      console.error("Failed to set device offline:", e);
    } finally {
      setLoading(false);
    }
  };

  const copyText = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="space-y-6 max-w-5xl">
      {/* ── CARD 0: Multi-Device Sync Engine Status & Control (Step 9) ── */}
      <DeviceSyncStatusCard onRefresh={fetchDevicesAndCurrent} />

      {/* ── CARD 1: Remote Access Gateway & Mobile Pairing (Host Mode) ── */}
      <div className="rounded-xl border border-border bg-card p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Radio className="h-5 w-5 text-rose-500" />
              <h2 className="text-base font-semibold text-foreground">
                Remote Access Gateway & Mobile Pairing
              </h2>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Allow SuperConsole on your Android, iOS phone, or secondary laptop to connect to this machine
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {gateway?.isRunning ? (
              <Badge className="bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 gap-1.5 font-medium text-xs py-1">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                {gateway.allowLan ? `LAN Live (${gateway.port})` : `Localhost Only (${gateway.port})`}
              </Badge>
            ) : (
              <Badge variant="outline" className="text-muted-foreground text-xs py-1">
                Gateway Stopped
              </Badge>
            )}

            <Button
              size="sm"
              variant={gateway?.allowLan ? "secondary" : "outline"}
              className="h-8 text-xs font-medium"
              onClick={() => handleToggleAllowLan(!gateway?.allowLan)}
              disabled={gatewayLoading}
              title="By default the gateway binds 127.0.0.1 only. LAN mode serves plaintext HTTP on your local network — prefer Tailscale or an SSH tunnel on shared Wi-Fi."
            >
              {gateway?.allowLan ? "Disable LAN" : "Enable LAN"}
            </Button>

            <Button
              size="sm"
              variant={gateway?.isRunning ? "destructive" : "default"}
              className="h-8 text-xs font-medium"
              onClick={() => handleToggleGateway(!gateway?.isRunning)}
              disabled={gatewayLoading}
            >
              {gatewayLoading && <RefreshCw className="h-3.5 w-3.5 animate-spin mr-1.5" />}
              {gateway?.isRunning ? "Stop Gateway" : "Start Gateway"}
            </Button>
          </div>
        </div>

        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-700 dark:text-amber-300">
          {gateway?.allowLan ? (
            <>
              <strong>LAN mode active (plaintext HTTP):</strong> Bearer tokens and terminal streams are unencrypted on your local network and can be sniffed on shared Wi-Fi. For remote access outside a trusted LAN, disable LAN (bind <code>127.0.0.1</code>) and connect over <strong>Tailscale</strong> (HTTPS/WireGuard) or an SSH tunnel.
            </>
          ) : (
            <>
              <strong>Security note:</strong> Enabling LAN binds the gateway over <strong>plaintext HTTP</strong> on your Wi-Fi/LAN. Keep <strong>Localhost Only</strong> and use <strong>Tailscale</strong> or WireGuard for encrypted remote access.
            </>
          )}
        </div>

        {gateway && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 pt-2 border-t border-border/60">
            {/* Left Column: Network IPs & Token */}
            <div className="md:col-span-7 space-y-4">
              <div>
                <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <Network className="h-3.5 w-3.5 text-muted-foreground" />
                  Available Network Addresses
                </span>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Devices on your Wi-Fi LAN or Tailscale WireGuard mesh can reach this machine:
                </p>

                <div className="mt-2.5 space-y-2">
                  {/* Tailscale Address */}
                  <div className="flex items-center justify-between p-2.5 rounded-lg border border-border/70 bg-muted/20 text-xs">
                    <div className="flex items-center gap-2">
                      <span className={cn(
                        "h-2 w-2 rounded-full",
                        gateway.tailscaleIp ? "bg-emerald-500" : "bg-muted-foreground"
                      )} />
                      <span className="font-medium text-foreground">Tailscale Mesh IP</span>
                    </div>
                    {gateway.tailscaleIp ? (
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-emerald-500 font-semibold">
                          http://{gateway.tailscaleIp}:{gateway.port}
                        </span>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 text-muted-foreground hover:text-foreground"
                          onClick={() => copyText(`http://${gateway.tailscaleIp}:${gateway.port}`, "tailscale-ip")}
                        >
                          {copiedId === "tailscale-ip" ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                        </Button>
                      </div>
                    ) : (
                      <span className="text-[11px] text-muted-foreground italic">Tailscale offline</span>
                    )}
                  </div>

                  {/* Local Wi-Fi / LAN Address */}
                  <div className="flex items-center justify-between p-2.5 rounded-lg border border-border/70 bg-muted/20 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-blue-500" />
                      <span className="font-medium text-foreground">Local Wi-Fi / LAN IP</span>
                    </div>
                    {gateway.localIp ? (
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-foreground font-semibold">
                          http://{gateway.localIp}:{gateway.port}
                        </span>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 text-muted-foreground hover:text-foreground"
                          onClick={() => copyText(`http://${gateway.localIp}:${gateway.port}`, "lan-ip")}
                        >
                          {copiedId === "lan-ip" ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                        </Button>
                      </div>
                    ) : (
                      <span className="text-[11px] text-muted-foreground italic">127.0.0.1</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Pairing Token */}
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <KeyRound className="h-3.5 w-3.5 text-muted-foreground" />
                    Security Pairing Token
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 text-[11px] gap-1 text-muted-foreground hover:text-foreground"
                    onClick={handleRegenerateToken}
                    disabled={gatewayLoading}
                  >
                    <RotateCw className="h-3 w-3" />
                    <span>Rotate</span>
                  </Button>
                </div>

                <div className="mt-1.5 flex items-center gap-2">
                  <div className="flex-1 font-mono text-xs bg-muted/40 border border-border/70 rounded-md px-3 py-1.5 text-foreground truncate">
                    {gateway.tokenMasked}
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 gap-1 text-xs shrink-0"
                    onClick={() => copyText(gateway.token, "token")}
                  >
                    {copiedId === "token" ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>Copy Token</span>
                  </Button>
                </div>
              </div>
            </div>

            {/* Right Column: Instant Mobile Pairing QR Code */}
            <div className="md:col-span-5 flex flex-col items-center justify-center p-4 rounded-xl border border-border/60 bg-muted/15 text-center">
              <span className="text-xs font-semibold text-foreground flex items-center gap-1.5 mb-1.5">
                <QrCode className="h-4 w-4 text-primary" />
                Mobile QR Pairing
              </span>
              <p className="text-[11px] text-muted-foreground mb-3 max-w-[240px]">
                Scan with your iPhone, iPad, or Android camera to open Mobile Shell in Safari instantly
              </p>

              <div className="p-3 bg-white rounded-xl shadow-xs border border-border/40">
                <QRCodeSVG
                  value={gateway.pairingUrl || `http://${gateway.localIp || "127.0.0.1"}:1420/mobile`}
                  size={140}
                  level="M"
                  marginSize={1}
                />
              </div>

              <div className="mt-2.5 flex flex-col items-center gap-1.5 w-full">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs gap-1.5"
                  onClick={() => copyText(gateway.pairingUrl || `http://${gateway.localIp || "127.0.0.1"}:1420/mobile`, "pair-url")}
                >
                  {copiedId === "pair-url" ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                  <span>Copy Pairing Link</span>
                </Button>
                <span className="font-mono text-[10px] text-muted-foreground select-all break-all max-w-[220px]">
                  {gateway.pairingUrl || `http://${gateway.localIp || "127.0.0.1"}:1420/mobile`}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Per-Device Companion Tokens (Expiring & Revocable) */}
        <div className="pt-4 border-t border-border/60 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="text-xs font-semibold text-foreground">
                Per-Device Companion Tokens
              </span>
              <p className="text-[11px] text-muted-foreground">
                Issue dedicated expiring tokens for each phone or iPad and revoke them individually anytime.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <Input
              className="h-8 text-xs flex-1"
              placeholder="Device name (e.g. iPhone 16 Pro, Work iPad)"
              value={newCompanionName}
              onChange={(e) => setNewCompanionName(e.target.value)}
            />
            <select
              value={newCompanionTtl}
              onChange={(e) => setNewCompanionTtl(Number(e.target.value))}
              className="h-8 rounded-md border border-border bg-background px-2 text-xs"
            >
              <option value={7}>Expires in 7 days</option>
              <option value={30}>Expires in 30 days</option>
              <option value={90}>Expires in 90 days</option>
            </select>
            <Button
              size="sm"
              className="h-8 text-xs shrink-0"
              onClick={handleIssueCompanionToken}
              disabled={tokenBusy || !newCompanionName.trim()}
            >
              Issue Device Token
            </Button>
          </div>

          {issuedCompanion && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-medium text-emerald-600 dark:text-emerald-400">
                <span>
                  Token issued for {issuedCompanion.deviceName} (copy now — shown once)
                </span>
                <button
                  type="button"
                  onClick={() => setIssuedCompanion(null)}
                  className="text-[11px] underline"
                >
                  Dismiss
                </button>
              </div>
              <div className="flex items-center gap-2">
                <code className="flex-1 truncate rounded bg-background/80 px-2 py-1 font-mono text-[11px]">
                  {issuedCompanion.token}
                </code>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() => copyText(issuedCompanion.token, "issued-companion")}
                >
                  {copiedId === "issued-companion" ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                </Button>
              </div>
            </div>
          )}

          {companionTokens.length > 0 && (
            <div className="space-y-1.5">
              {companionTokens.map((t) => {
                const isRevoked = Boolean(t.revokedAt);
                const isExpired = Boolean(t.expiresAt && new Date(t.expiresAt).getTime() <= Date.now());
                const isActive = !isRevoked && !isExpired;
                return (
                  <div
                    key={t.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-border/60 bg-muted/15 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-foreground truncate">
                          {t.deviceName || t.name}
                        </span>
                        <code className="text-[11px] text-muted-foreground font-mono">
                          {t.tokenMasked}
                        </code>
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px] h-4 px-1.5",
                            isActive
                              ? "border-emerald-500/30 text-emerald-500"
                              : "border-destructive/30 text-destructive",
                          )}
                        >
                          {isRevoked ? "Revoked" : isExpired ? "Expired" : "Active"}
                        </Badge>
                      </div>
                      <div className="text-[11px] text-muted-foreground flex flex-wrap gap-3">
                        {t.expiresAt && <span>Expires {new Date(t.expiresAt).toLocaleDateString()}</span>}
                        {t.lastUsedAt && <span>Last used {formatLastSeen(t.lastUsedAt)}</span>}
                      </div>
                    </div>
                    {isActive && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 text-xs text-destructive hover:bg-destructive/10 self-end sm:self-center"
                        onClick={() => handleRevokeCompanionToken(t.id)}
                        disabled={tokenBusy}
                      >
                        Revoke
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ── CARD 2: Connect to Remote Host (Client Mode) ── */}
      <div className="rounded-xl border border-border bg-card p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Smartphone className="h-5 w-5 text-primary" />
              <h2 className="text-base font-semibold text-foreground">
                Connect to Remote SuperConsole Host
              </h2>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Control another machine (Mac desktop, workstation, or remote server) from this device
            </p>
          </div>

          {activeRemote && (
            <Badge className="bg-primary/15 text-primary border border-primary/30 gap-1.5 py-1 text-xs">
              <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
              Connected
            </Badge>
          )}
        </div>

        {activeRemote ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-lg border border-primary/40 bg-primary/5">
            <div className="space-y-1">
              <div className="flex items-center gap-2 font-semibold text-sm text-foreground">
                <Laptop className="h-4 w-4 text-primary" />
                <span>{activeRemote.hostname || "Remote SuperConsole Host"}</span>
              </div>
              <div className="font-mono text-xs text-muted-foreground">
                URL: {activeRemote.url}
              </div>
              {activeRemote.connectedAt && (
                <div className="text-[11px] text-muted-foreground">
                  Connected since {new Date(activeRemote.connectedAt).toLocaleTimeString()}
                </div>
              )}
            </div>

            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 text-xs text-destructive hover:bg-destructive/10"
              onClick={handleDisconnectRemote}
            >
              <Unplug className="h-3.5 w-3.5" />
              <span>Disconnect</span>
            </Button>
          </div>
        ) : (
          <div className="space-y-3 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-medium text-muted-foreground">
                  Remote Host URL (IP & Port)
                </label>
                <Input
                  className="mt-1 h-8 text-xs font-mono"
                  placeholder="e.g. http://100.82.14.22:4665 or http://192.168.1.15:4665"
                  value={remoteUrlInput}
                  onChange={(e) => setRemoteUrlInput(e.target.value)}
                />
              </div>

              <div>
                <label className="text-[11px] font-medium text-muted-foreground">
                  Pairing Security Token
                </label>
                <Input
                  type="password"
                  className="mt-1 h-8 text-xs font-mono"
                  placeholder="ct••••••••••••••••••••••••••••••••••••"
                  value={remoteTokenInput}
                  onChange={(e) => setRemoteTokenInput(e.target.value)}
                />
              </div>
            </div>

            {connectError && (
              <div className="text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded-md p-2">
                {connectError}
              </div>
            )}

            {connectSuccess && (
              <div className="text-xs text-emerald-500 bg-emerald-500/10 border border-emerald-500/20 rounded-md p-2">
                {connectSuccess}
              </div>
            )}

            <div className="flex justify-end pt-1">
              <Button
                size="sm"
                className="h-8 text-xs gap-1.5 font-medium"
                onClick={handleConnectRemote}
                disabled={connectingRemote}
              >
                {connectingRemote && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
                <span>Test & Connect</span>
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* ── CARD 3: Registered Devices ── */}
      <div className="rounded-xl border border-border bg-card p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Laptop className="h-5 w-5 text-primary" />
              <h2 className="text-base font-semibold text-foreground">Registered Devices</h2>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Machines and cloud instances running SuperConsole with secure multi-device presence
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              className="h-8 gap-1.5 text-xs"
              onClick={handleManualHeartbeat}
              disabled={loading}
            >
              <Signal className="h-3.5 w-3.5 text-emerald-500" />
              <span>Ping Now</span>
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-8 w-8 p-0"
              onClick={fetchDevicesAndCurrent}
              disabled={loading}
            >
              <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            </Button>
          </div>
        </div>

        {/* Lightweight Heartbeat Info Banner */}
        <div className="flex items-center gap-3 rounded-lg border border-border/60 bg-muted/20 px-3.5 py-2.5 text-xs text-muted-foreground">
          <Info className="h-4 w-4 shrink-0 text-primary" />
          <span>
            Heartbeats are broadcast on a low-overhead 10-minute cadence to preserve battery, minimize SQLite/Turso writes, and prevent quota exhaustion.
          </span>
        </div>

        {/* Device List */}
        <div className="space-y-3">
          {devices.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
              No registered devices found. Ping a heartbeat to register this machine.
            </div>
          ) : (
            devices.map((device) => {
              const isCurrent = device.id === currentDeviceId;
              const isOnline = device.status === "online";

              return (
                <div
                  key={device.id}
                  className={cn(
                    "flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border p-4 transition-colors",
                    isCurrent
                      ? "border-primary/40 bg-primary/5"
                      : "border-border/60 bg-card hover:bg-muted/10"
                  )}
                >
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-md bg-muted text-muted-foreground shrink-0">
                      <HardDrive className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-foreground">
                          {(nameCounts[device.name] || 0) > 1
                            ? `${device.name} · ${device.id.slice(-4)}`
                            : device.name}
                        </span>
                        {isCurrent && (
                          <Badge variant="default" className="text-[10px] h-5 bg-primary/20 text-primary hover:bg-primary/30 border border-primary/30">
                            This Device
                          </Badge>
                        )}
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px] h-5 gap-1 capitalize font-medium",
                            isOnline
                              ? "border-emerald-500/30 text-emerald-500 bg-emerald-500/10"
                              : "border-border text-muted-foreground"
                          )}
                        >
                          <span
                            className={cn(
                              "h-1.5 w-1.5 rounded-full",
                              isOnline ? "bg-emerald-500" : "bg-muted-foreground"
                            )}
                          />
                          {device.status}
                        </Badge>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                        <span className="capitalize">{device.os}</span>
                        {device.ipAddress && <span>• {device.ipAddress}</span>}
                        <span>• Last seen {formatLastSeen(device.lastSeenAt)}</span>
                      </div>

                      <div className="mt-1.5 flex items-center gap-2">
                        <span className="font-mono text-[11px] text-muted-foreground/80">
                          ID: {device.id}
                        </span>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-5 w-5 text-muted-foreground hover:text-foreground"
                          onClick={() => copyText(device.id, device.id)}
                        >
                          {copiedId === device.id ? (
                            <Check className="h-3 w-3 text-emerald-500" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </Button>
                      </div>
                    </div>
                  </div>

                  {isCurrent && (
                    <div className="flex items-center gap-2 self-end sm:self-center">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 text-xs text-muted-foreground hover:text-destructive gap-1"
                        onClick={handleSetOffline}
                      >
                        <PowerOff className="h-3 w-3" />
                        <span>Set Offline</span>
                      </Button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* ── CARD 4: Embedded Live System Monitor ── */}
      <SystemResourceMonitor />
    </div>
  );
}
