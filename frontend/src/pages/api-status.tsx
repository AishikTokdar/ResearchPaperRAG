import * as React from "react";
import {
  BookOpen,
  ChevronDown,
  ExternalLink,
  FileJson2,
  RefreshCw,
  ServerOff,
  ShieldCheck,
  Cpu,
} from "lucide-react";
import { PageWrapper, SectionWrapper } from "@/components/layout/page-wrapper";
import { MotionArtwork } from "@/components/layout/motion-artwork";
import { GlassCard, GlassCardContent } from "@/components/ui/glass-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { fetchRuntimeSummary } from "@/lib/api";
import { joinApiUrl } from "@/lib/constants";
import { resolveApiBaseUrl } from "@/lib/env";
import { useHealth } from "@/context/health-context";
import type { RuntimeSummary, RuntimeProviderRow } from "@/types";
import { moveXraySpotlight, resetXraySpotlight } from "@/lib/xray-motion";

export function ApiStatusPage() {
  const { isOffline, isProlongedOffline, checkNow } = useHealth();
  const [data, setData] = React.useState<RuntimeSummary | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);
  const [checkedAt, setCheckedAt] = React.useState<Date | null>(null);
  const [providerFilter, setProviderFilter] = React.useState<"all" | "needs-attention">("all");
  const activeApiUrl = resolveApiBaseUrl() || window.location.origin;

  const load = React.useCallback(async (isRefresh: boolean) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setErr(null);
    try {
      const d = await fetchRuntimeSummary();
      setData(d);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to load");
      setData(null);
    } finally {
      setCheckedAt(new Date());
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  React.useEffect(() => {
    void load(false);
  }, [load]);

  const docsUrl = joinApiUrl("/docs");
  const apiStatus = data?.status ?? (loading ? "Checking…" : "Offline");
  const statusTitle = apiStatus === "ok" ? "Operational" : apiStatus.charAt(0).toUpperCase() + apiStatus.slice(1);
  const providers = data?.providers_detail ?? [];
  const visibleProviders = providers.filter((provider) => providerFilter === "all" || provider.status !== "working");

  const getStatusLabel = (status: string) => {
    switch (status) {
      case "working":
        return "Configured";
      case "disabled":
        return "Disabled by server policy";
      case "api_key_not_set":
        return "API Key Not Set";
      case "invalid_api_key":
        return "Invalid API Key";
      case "partial":
        return "Partial";
      case "unavailable":
        return "Unavailable";
      default:
        return status;
    }
  };

  const getStatusBadgeVariant = (status: string) => {
    switch (status) {
      case "working":
      case "ok":
        return "success";
      case "partial":
      case "degraded":
        return "warning";
      case "invalid_api_key":
      case "error":
        return "destructive";
      case "api_key_not_set":
      case "unavailable":
      default:
        return "secondary";
    }
  };

  return (
    <PageWrapper scene="status" title="API Status">
      <SectionWrapper>
        <p className="section-kicker">Service overview</p>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
          <div>
            <h1 className="editorial-title mb-2 text-4xl sm:text-6xl">Backend system <em className="text-[var(--accent)]">status.</em></h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono break-all">
              Base URL: <span className="font-semibold text-emerald-700 dark:text-emerald-400">{activeApiUrl}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void load(true)}
              disabled={loading || refreshing}
            >
              <RefreshCw className={`w-3.5 h-3.5 mr-1 ${refreshing ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Button variant="outline" size="sm" asChild>
              <a href={docsUrl} target="_blank" rel="noopener noreferrer">
                <BookOpen className="w-3.5 h-3.5 mr-1" />
                OpenAPI Docs
                <ExternalLink className="w-3 h-3 ml-1 opacity-50" />
              </a>
            </Button>
          </div>
        </div>

        {(err || isOffline) && (
          <GlassCard
            role="alert"
            padding="default"
            className="mb-6 border-red-500/40 bg-red-50/80 dark:bg-red-950/30 text-red-700 dark:text-red-300 shadow-sm"
          >
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-lg bg-red-500/20 text-red-500 shrink-0 mt-0.5">
                  <ServerOff className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-red-800 dark:text-red-200">
                    Backend Service Offline / Unreachable
                  </h3>
                  <p className="text-xs text-red-700 dark:text-red-300/90 mt-1 leading-relaxed">
                    Could not establish a connection to <code className="font-mono bg-red-100 dark:bg-red-900/50 px-1 py-0.5 rounded text-[11px]">{activeApiUrl}</code>.
                    {isProlongedOffline && (
                      <span className="block mt-1 text-zinc-600 dark:text-zinc-400">
                        • <strong>Hosted backend:</strong> A sleeping instance may need time to restart. Open its health endpoint and retry when it responds.
                        <br />
                        • <strong>Local development:</strong> From the project root, start FastAPI with <code className="font-mono text-[11px]">python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000 --no-proxy-headers</code>.
                      </span>
                    )}
                  </p>
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  void checkNow();
                  void load(true);
                }}
                disabled={loading || refreshing}
                className="shrink-0 bg-red-500/10 hover:bg-red-500/20 text-red-800 dark:text-red-200 border-red-500/30 gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
                Wake / Test Connection
              </Button>
            </div>
          </GlassCard>
        )}

        <div className="xray-status-signal xray-spotlight mb-4" onPointerMove={moveXraySpotlight} onPointerLeave={resetXraySpotlight}>
          <div>
            <p className="section-kicker">API Status</p>
            <p role="status" className="editorial-title text-4xl">{statusTitle}</p>
            {checkedAt && <p className="mt-2 text-sm text-[var(--text-muted)]">Last checked <time dateTime={checkedAt.toISOString()}>{checkedAt.toLocaleTimeString()}</time></p>}
          </div>
          <div className="status-motion-side">
            <Badge variant={data?.status ? getStatusBadgeVariant(data.status) : (isOffline || err ? "destructive" : "secondary")}>
              {data ? "Connected" : loading ? "Checking" : "Unreachable"}
            </Badge>
            <MotionArtwork scene="status" signal={loading || refreshing ? "checking" : data ? "ready" : "offline"} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">

          <GlassCard padding="default">
            <GlassCardContent className="space-y-1">
              <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
                <span>Active Model</span>
                <Cpu className="w-4 h-4" />
              </div>
              <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                {data?.default_model ?? (loading ? "Checking…" : "Unavailable")}
              </div>
            </GlassCardContent>
          </GlassCard>

          <GlassCard padding="default">
            <GlassCardContent className="space-y-1">
              <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
                <span>Chunk Size</span>
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {data?.embedding_chunk_tokens ? `${data.embedding_chunk_tokens} tokens` : "Unavailable"}
              </div>
            </GlassCardContent>
          </GlassCard>

          <GlassCard padding="default">
            <GlassCardContent className="space-y-1">
              <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
                <span>Overlaps</span>
                <FileJson2 className="w-4 h-4" />
              </div>
              <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {data?.embedding_overlap_tokens !== undefined ? `${data.embedding_overlap_tokens} tokens` : "Unavailable"}
              </div>
            </GlassCardContent>
          </GlassCard>
        </div>

        {providers.length > 0 && (
          <section className="space-y-4" aria-labelledby="provider-heading">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="provider-heading" className="editorial-title text-3xl">Configured providers</h2>
              <div className="site-segments" role="group" aria-label="Provider filter">
                <button type="button" aria-pressed={providerFilter === "all"} onClick={() => setProviderFilter("all")}>All providers</button>
                <button type="button" aria-pressed={providerFilter === "needs-attention"} onClick={() => setProviderFilter("needs-attention")}>Needs attention</button>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {visibleProviders.map((prov: RuntimeProviderRow) => (
                <details key={prov.id} className="site-provider">
                  <summary>
                    <strong>{prov.display_name}</strong>
                    <Badge variant={getStatusBadgeVariant(prov.status)}>{getStatusLabel(prov.status)}</Badge>
                    <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </summary>
                  <dl>
                    <div><dt>Generation</dt><dd>{prov.llm_ready ? "Ready" : "Unavailable"}</dd></div>
                    <div><dt>Embeddings</dt><dd>{prov.embedding_ready ? "Ready" : "Unavailable"}</dd></div>
                  </dl>
                </details>
              ))}
              {visibleProviders.length === 0 && <p role="status" className="text-sm text-[var(--text-muted)]">No providers need attention.</p>}
            </div>
          </section>
        )}
      </SectionWrapper>
    </PageWrapper>
  );
}
