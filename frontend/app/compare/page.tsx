"use client";

import { FormEvent, useEffect, useState } from "react";
import ErrorAlert from "@/components/ErrorAlert";
import SourceCard from "@/components/SourceCard";
import {
  ApiError,
  CompanyOption,
  CompareResponse,
  comparePolicies,
  getPolicies,
} from "@/lib/api";
import { getCompanyBadge } from "@/lib/badges";

const EXAMPLE_COMPARISONS = [
  "What is the waiting period for pre-existing diseases?",
  "What is the free look period?",
  "How are pre and post hospitalisation expenses covered?",
  "What is the road ambulance limit?",
];

const NOT_FOUND_TEXT = "Not found in the documents.";

export default function ComparePage() {
  const [companies, setCompanies] = useState<CompanyOption[]>([]);
  const [companyA, setCompanyA] = useState<string>("");
  const [companyB, setCompanyB] = useState<string>("");
  const [companyC, setCompanyC] = useState<string>("");
  const [showThird, setShowThird] = useState<boolean>(false);

  const [question, setQuestion] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [loadWarning, setLoadWarning] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isQuotaError, setIsQuotaError] = useState<boolean>(false);
  const [result, setResult] = useState<CompareResponse | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const data = await getPolicies();
        if (!active) return;
        setCompanies(data.companies);
        if (data.companies.length >= 1) setCompanyA(data.companies[0].company);
        if (data.companies.length >= 2) setCompanyB(data.companies[1].company);
        setLoadWarning(null);
      } catch (err) {
        if (!active) return;
        setLoadWarning(
          err instanceof Error ? err.message : "Could not load insurers from backend."
        );
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  function handleSwap() {
    setCompanyA(companyB);
    setCompanyB(companyA);
  }

  async function runCompare(queryText: string) {
    const trimmed = queryText.trim();
    if (!trimmed) {
      setIsQuotaError(false);
      setErrorMessage("Please enter a question to compare.");
      return;
    }

    const selected = [companyA, companyB, ...(showThird && companyC ? [companyC] : [])].filter(
      Boolean
    );
    const unique = Array.from(new Set(selected));
    if (unique.length < 2) {
      setIsQuotaError(false);
      setErrorMessage("Please select at least two distinct insurers to compare.");
      return;
    }

    setLoading(true);
    setErrorMessage(null);
    setIsQuotaError(false);

    try {
      const data = await comparePolicies({
        question: trimmed,
        companies: unique,
      });
      setResult(data);
    } catch (err) {
      setResult(null);
      if (err instanceof ApiError && err.status === 429) {
        setIsQuotaError(true);
        setErrorMessage(err.message);
      } else {
        setIsQuotaError(false);
        setErrorMessage(
          err instanceof Error ? err.message : "Failed to compare policies."
        );
      }
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    runCompare(question);
  }

  function handleExampleClick(ex: string) {
    setQuestion(ex);
    runCompare(ex);
  }

  const colCount = result ? result.results.length : showThird && companyC ? 3 : 2;
  const gridColsClass =
    colCount >= 3 ? "grid-cols-1 lg:grid-cols-3" : "grid-cols-1 lg:grid-cols-2";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Compare Insurance Policies
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Ask one question and compare grounded answers and citations side-by-side across insurers.
          </p>
        </div>
        {companies.length > 0 && (
          <div className="inline-flex items-center gap-2 self-start rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 shadow-xs">
            <span className="h-2 w-2 rounded-full bg-[#0F766E]" />
            <span>{companies.length} insurers available</span>
          </div>
        )}
      </div>

      {loadWarning && <ErrorAlert message={loadWarning} />}

      {/* Comparison builder card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12 items-end">
            <div className={showThird ? "md:col-span-4" : "md:col-span-5"}>
              <label
                htmlFor="compare-a"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500"
              >
                Insurer A
              </label>
              <select
                id="compare-a"
                value={companyA}
                onChange={(e) => setCompanyA(e.target.value)}
                disabled={loading || companies.length === 0}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-800 outline-none transition focus:border-[#0F766E] focus:bg-white focus:ring-2 focus:ring-[#0F766E]/20"
              >
                {companies.map((c) => (
                  <option key={c.company} value={c.company}>
                    {c.display_name} ({c.policy_count})
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-1 flex justify-center">
              <button
                type="button"
                onClick={handleSwap}
                disabled={loading || companies.length < 2}
                title="Swap Insurer A and Insurer B"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 transition hover:border-[#0F766E]/40 hover:bg-[#F0FDFA] hover:text-[#0F766E] disabled:opacity-50"
              >
                ⇄
              </button>
            </div>

            <div className={showThird ? "md:col-span-3" : "md:col-span-4"}>
              <label
                htmlFor="compare-b"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500"
              >
                Insurer B
              </label>
              <select
                id="compare-b"
                value={companyB}
                onChange={(e) => setCompanyB(e.target.value)}
                disabled={loading || companies.length === 0}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-800 outline-none transition focus:border-[#0F766E] focus:bg-white focus:ring-2 focus:ring-[#0F766E]/20"
              >
                {companies.map((c) => (
                  <option key={c.company} value={c.company}>
                    {c.display_name} ({c.policy_count})
                  </option>
                ))}
              </select>
            </div>

            {showThird ? (
              <div className="md:col-span-4 flex gap-2 items-end">
                <div className="flex-1">
                  <label
                    htmlFor="compare-c"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500"
                  >
                    Insurer C
                  </label>
                  <select
                    id="compare-c"
                    value={companyC}
                    onChange={(e) => setCompanyC(e.target.value)}
                    disabled={loading || companies.length === 0}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-800 outline-none transition focus:border-[#0F766E] focus:bg-white focus:ring-2 focus:ring-[#0F766E]/20"
                  >
                    <option value="">Select 3rd insurer...</option>
                    {companies.map((c) => (
                      <option key={c.company} value={c.company}>
                        {c.display_name} ({c.policy_count})
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowThird(false);
                    setCompanyC("");
                  }}
                  className="h-[42px] rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Remove
                </button>
              </div>
            ) : (
              <div className="md:col-span-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowThird(true)}
                  disabled={loading || companies.length < 3}
                  className="w-full h-[42px] rounded-xl border border-dashed border-slate-300 px-3 text-xs font-semibold text-slate-600 transition hover:border-[#0F766E] hover:text-[#0F766E] disabled:opacity-40"
                >
                  + 3rd Insurer
                </button>
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor="compare-question"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500"
            >
              Comparison Question
            </label>
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <input
                id="compare-question"
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                disabled={loading}
                placeholder="e.g., What is the waiting period for pre-existing diseases?"
                className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/20"
              />
              <button
                type="submit"
                disabled={loading || companies.length < 2}
                className="btn-teal inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm whitespace-nowrap"
              >
                {loading ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                    <span>Comparing...</span>
                  </>
                ) : (
                  <span>Compare Policies</span>
                )}
              </button>
            </div>
          </div>

          <div className="pt-1">
            <div className="mb-2 text-xs font-semibold text-slate-500">Quick comparisons:</div>
            <div className="flex flex-wrap gap-2">
              {EXAMPLE_COMPARISONS.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  disabled={loading || companies.length < 2}
                  onClick={() => handleExampleClick(ex)}
                  className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-[#0F766E]/40 hover:bg-[#F0FDFA] hover:text-[#0F766E] disabled:opacity-50"
                >
                  {ex}
                </button>
              ))}
            </div>
          </div>
        </form>
      </section>

      {errorMessage && <ErrorAlert message={errorMessage} isQuota={isQuotaError} />}

      {/* Loading skeleton */}
      {loading && (
        <div className={`grid gap-6 ${gridColsClass}`}>
          {Array.from({ length: colCount }).map((_, idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm animate-pulse space-y-3"
            >
              <div className="h-5 w-28 rounded-full bg-slate-200" />
              <div className="h-4 w-full rounded bg-slate-100" />
              <div className="h-4 w-5/6 rounded bg-slate-100" />
              <div className="h-20 w-full rounded-xl bg-slate-100" />
            </div>
          ))}
        </div>
      )}

      {/* Side-by-side comparison results */}
      {!loading && result && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-600">
              Side-by-Side Comparison
            </h2>
            <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#0F766E] border border-[#0F766E]/20">
              Total latency: {(result.latency_ms / 1000).toFixed(2)}s
            </span>
          </div>

          <div className={`grid gap-6 items-start ${gridColsClass}`}>
            {result.results.map((item) => {
              const badge = getCompanyBadge(item.company);
              const isNotFound = item.answer.trim() === NOT_FOUND_TEXT;
              return (
                <section
                  key={item.company}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4"
                >
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <span
                      className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                    <span className="text-xs font-medium text-slate-500">
                      {item.chunks.length} source{item.chunks.length === 1 ? "" : "s"}
                    </span>
                  </div>

                  {isNotFound ? (
                    <div className="rounded-xl border border-slate-300 bg-slate-100 p-4 text-xs text-slate-700">
                      <div className="font-semibold text-slate-900">{NOT_FOUND_TEXT}</div>
                      <p className="mt-1 text-slate-600">
                        No matching clause found in {badge.label} documents.
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-slate-200 border-l-4 border-l-[#0F766E] bg-[#F0FDFA]/65 p-4 text-sm leading-relaxed text-slate-800 whitespace-pre-line">
                      {item.answer}
                    </div>
                  )}

                  {item.chunks.length > 0 && (
                    <div className="space-y-2.5">
                      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Citations
                      </div>
                      {item.chunks.map((chunk, idx) => (
                        <SourceCard
                          key={`${item.company}-${chunk.file}-${chunk.page}-${idx}`}
                          chunk={chunk}
                          index={idx}
                          compact
                        />
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
