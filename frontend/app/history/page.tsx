"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import ErrorAlert from "@/components/ErrorAlert";
import SourceCard from "@/components/SourceCard";
import { HistoryItem, deleteHistoryItem, getHistory } from "@/lib/api";
import { getCompanyBadge } from "@/lib/badges";

type ModeFilter = "all" | "ask" | "compare";

export default function HistoryPage() {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [modeFilter, setModeFilter] = useState<ModeFilter>("all");
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [expandedIds, setExpandedIds] = useState<Record<number, boolean>>({});
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getHistory(50);
      setItems(data);
      setErrorMessage(null);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Could not load query history from PostgreSQL."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function initLoad() {
      try {
        const data = await getHistory(50);
        if (!active) return;
        setItems(data);
        setErrorMessage(null);
      } catch (err) {
        if (!active) return;
        setErrorMessage(
          err instanceof Error ? err.message : "Could not load query history from PostgreSQL."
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

  function toggleSources(id: number) {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  async function handleDelete(id: number) {
    setDeletingId(id);
    setErrorMessage(null);
    try {
      await deleteHistoryItem(id);
      setItems((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Could not delete history entry."
      );
    } finally {
      setDeletingId(null);
    }
  }

  const filteredItems = items.filter((item) => {
    if (modeFilter !== "all" && item.mode !== modeFilter) return false;
    if (!searchTerm.trim()) return true;
    const q = searchTerm.trim().toLowerCase();
    return (
      item.question.toLowerCase().includes(q) ||
      item.answer_text.toLowerCase().includes(q) ||
      (item.company_filter || "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Query History
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Past Ask and Compare conversations saved in PostgreSQL.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start">
          <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 shadow-xs">
            <span className="h-2 w-2 rounded-full bg-[#0F766E]" />
            <span>{items.length} saved queries</span>
          </span>
          <button
            type="button"
            onClick={loadHistory}
            disabled={loading}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50"
          >
            Refresh
          </button>
        </div>
      </div>

      {/* Filters */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1.5">
          {(["all", "ask", "compare"] as ModeFilter[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setModeFilter(mode)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition ${
                modeFilter === mode
                  ? "bg-[#0F766E] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {mode}
            </button>
          ))}
        </div>

        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Search past questions, answers, or insurers..."
          className="w-full sm:w-80 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-[#0F766E] focus:bg-white focus:ring-2 focus:ring-[#0F766E]/20"
        />
      </section>

      {errorMessage && <ErrorAlert message={errorMessage} />}

      {loading ? (
        <div className="space-y-4 animate-pulse">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-32 rounded-2xl bg-white border border-slate-200" />
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div className="text-base font-bold text-slate-900">
            {items.length === 0 ? "No queries saved yet" : "No history matches your filter"}
          </div>
          <p className="mt-1 text-sm text-slate-600">
            {items.length === 0
              ? "Run a question on the Ask or Compare page to record it in PostgreSQL."
              : "Try clearing the search box or switching the mode filter."}
          </p>
          {items.length === 0 && (
            <div className="mt-5 flex justify-center gap-3">
              <Link href="/" className="btn-teal px-4 py-2 text-sm">
                Go to Ask
              </Link>
              <Link
                href="/compare"
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Go to Compare
              </Link>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredItems.map((item) => {
            const isExpanded = Boolean(expandedIds[item.id]);
            const companyTokens = item.company_filter
              ? item.company_filter
                  .split(",")
                  .map((c) => c.trim())
                  .filter(Boolean)
              : [];
            const timestamp = new Date(item.created_at).toLocaleString();

            return (
              <article
                key={item.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                        item.mode === "compare"
                          ? "bg-indigo-100 text-indigo-800"
                          : "bg-teal-100 text-[#0F766E]"
                      }`}
                    >
                      {item.mode}
                    </span>

                    {companyTokens.length > 0 ? (
                      companyTokens.map((comp) => {
                        const badge = getCompanyBadge(comp);
                        return (
                          <span
                            key={comp}
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        );
                      })
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                        All Companies
                      </span>
                    )}

                    <span className="text-xs text-slate-500">{timestamp}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                      {(item.latency_ms / 1000).toFixed(2)}s
                    </span>
                    <button
                      type="button"
                      disabled={deletingId === item.id}
                      onClick={() => handleDelete(item.id)}
                      className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-50"
                    >
                      {deletingId === item.id ? "Deleting..." : "Delete"}
                    </button>
                  </div>
                </div>

                <h2 className="text-base font-bold text-slate-900">{item.question}</h2>

                <div className="rounded-xl border border-slate-200 border-l-4 border-l-[#0F766E] bg-[#F0FDFA]/60 p-4 text-sm leading-relaxed text-slate-800 whitespace-pre-line">
                  {item.answer_text}
                </div>

                {item.chunks_json.length > 0 && (
                  <div>
                    <button
                      type="button"
                      onClick={() => toggleSources(item.id)}
                      className="text-xs font-semibold text-[#0F766E] hover:text-[#115E59]"
                    >
                      {isExpanded
                        ? `Hide ${item.chunks_json.length} cited source(s)`
                        : `View ${item.chunks_json.length} cited source(s)`}
                    </button>

                    {isExpanded && (
                      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                        {item.chunks_json.map((chunk, idx) => (
                          <SourceCard
                            key={`${item.id}-${chunk.file}-${chunk.page}-${idx}`}
                            chunk={chunk}
                            index={idx}
                            compact
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
