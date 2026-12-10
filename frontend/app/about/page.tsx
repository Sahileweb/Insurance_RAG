"use client";

import { useCallback, useEffect, useState } from "react";
import ErrorAlert from "@/components/ErrorAlert";
import { HealthResponse, PolicyOut, getHealth, getPolicies } from "@/lib/api";
import { getCompanyBadge } from "@/lib/badges";

const PIPELINE_STEPS = [
  {
    title: "1. PDF Parsing & Chunking",
    detail:
      "PyMuPDF extracts text page-by-page and splits it into overlapping 300-word chunks (50-word overlap) with Company/Document metadata prefixes.",
  },
  {
    title: "2. Hybrid Retrieval (Dense + BM25)",
    detail:
      "Combines normalized BAAI/bge-small-en-v1.5 embeddings in ChromaDB with BM25Okapi keyword scoring via Reciprocal Rank Fusion (RRF, k=60).",
  },
  {
    title: "3. Grounded Generation",
    detail:
      "Top 5 passages are passed to Gemini (gemini-3.6-flash) with strict grounding instructions to cite insurers or reply 'Not found in the documents.'",
  },
  {
    title: "4. Full-Stack Persistence",
    detail:
      "FastAPI serves REST endpoints while PostgreSQL stores indexed document metadata (documents) and Ask/Compare logs (query_history).",
  },
];

export default function AboutPage() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [policies, setPolicies] = useState<PolicyOut[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const [h, p] = await Promise.all([
        getHealth(),
        getPolicies().catch(() => ({ policies: [], companies: [] })),
      ]);
      setHealth(h);
      setPolicies(p.policies);
    } catch (err) {
      setHealth(null);
      setErrorMessage(
        err instanceof Error ? err.message : "Could not connect to FastAPI backend."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function initLoad() {
      try {
        const [h, p] = await Promise.all([
          getHealth(),
          getPolicies().catch(() => ({ policies: [], companies: [] })),
        ]);
        if (!active) return;
        setHealth(h);
        setPolicies(p.policies);
        setErrorMessage(null);
      } catch (err) {
        if (!active) return;
        setHealth(null);
        setErrorMessage(
          err instanceof Error ? err.message : "Could not connect to FastAPI backend."
        );
      } finally {
        if (active) setLoading(false);
      }
    }
    initLoad();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            About PolicyLens AI
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Live backend diagnostics, hybrid RAG architecture, and indexed policy inventory.
          </p>
        </div>

        <button
          type="button"
          onClick={loadStatus}
          disabled={loading}
          className="self-start rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50"
        >
          {loading ? "Checking..." : "Refresh Status"}
        </button>
      </div>

      {errorMessage && <ErrorAlert message={errorMessage} />}

      {/* Live status cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            FastAPI Backend
          </div>
          <div className="mt-2 flex items-center gap-2">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                health ? "bg-emerald-500" : "bg-red-500"
              }`}
            />
            <span className="text-lg font-bold text-slate-900">
              {loading ? "Checking..." : health ? "Online" : "Offline"}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Status: {health ? health.status : "unreachable"}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            PostgreSQL Database
          </div>
          <div className="mt-2 flex items-center gap-2">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                health?.database_connected ? "bg-emerald-500" : "bg-amber-500"
              }`}
            />
            <span className="text-lg font-bold text-slate-900">
              {loading
                ? "Checking..."
                : health?.database_connected
                ? "Connected"
                : "Disconnected"}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 break-all">
            {health ? health.database : "Awaiting backend"}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Vector & Policy Index
          </div>
          <div className="mt-2 text-lg font-bold text-slate-900">
            {loading ? "..." : `${health?.indexed_chunks ?? 0} chunks`}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {policies.length} policies tracked in PostgreSQL
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Pipeline overview */}
        <section className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <h2 className="text-base font-bold text-slate-900">RAG Pipeline Architecture</h2>
          <div className="space-y-3">
            {PIPELINE_STEPS.map((step) => (
              <div
                key={step.title}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
              >
                <div className="text-sm font-bold text-[#0F766E]">{step.title}</div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{step.detail}</p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-[#0F766E]/20 bg-[#F0FDFA] p-4">
            <div className="text-xs font-bold uppercase tracking-wide text-[#0F766E]">
              Isolated Evaluation Benchmark (Hybrid Mode)
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-700">
              Evaluated strictly on <code>source=&quot;original&quot;</code> chunks via{" "}
              <code>evaluation/run_eval.py</code>: <strong>14/14 (100.0%)</strong> Top-5 File
              Hit and <strong>12/14 (85.7%)</strong> Top-5 Answer Hit.
            </p>
          </div>
        </section>

        {/* Supported policies */}
        <section className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Indexed Policies</h2>
            <span className="text-xs font-semibold text-slate-500">
              {policies.length} total
            </span>
          </div>

          {policies.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-500">
              Start the FastAPI backend with PostgreSQL configured to view live policy records.
            </div>
          ) : (
            <div className="space-y-2.5">
              {policies.map((pol) => {
                const badge = getCompanyBadge(pol.company);
                return (
                  <div
                    key={pol.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-semibold ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                      <span className="font-semibold text-slate-900">{pol.policy_name}</span>
                    </div>
                    <div className="flex items-center gap-2 text-slate-500">
                      <span>{pol.chunk_count} chunks</span>
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
                        {pol.source}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
