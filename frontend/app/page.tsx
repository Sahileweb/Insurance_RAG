"use client";

import { FormEvent, useEffect, useState } from "react";
import ErrorAlert from "@/components/ErrorAlert";
import SourceCard from "@/components/SourceCard";
import {
  ApiError,
  AskResponse,
  CompanyOption,
  askQuestion,
  getPolicies,
} from "@/lib/api";

const EXAMPLE_QUESTIONS = [
  "What is the waiting period for pre-existing diseases in Tata AIG Medicare?",
  "How much daily cash does HDFC ERGO Optima Secure give for a shared room?",
  "Does LIC Tech-Term pay any maturity benefit if I survive the policy term?",
  "What is the road ambulance limit in ICICI Lombard Complete Health Insurance?",
];

const NOT_FOUND_TEXT = "Not found in the documents.";

export default function AskPage() {
  const [companies, setCompanies] = useState<CompanyOption[]>([]);
  const [totalPolicies, setTotalPolicies] = useState<number | null>(null);
  const [policiesWarning, setPoliciesWarning] = useState<string | null>(null);

  const [selectedCompany, setSelectedCompany] = useState<string>("");
  const [question, setQuestion] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [result, setResult] = useState<AskResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isQuotaError, setIsQuotaError] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    async function loadPolicies() {
      try {
        const data = await getPolicies();
        if (!active) return;
        setCompanies(data.companies);
        setTotalPolicies(data.policies.length);
        setPoliciesWarning(null);
      } catch (err) {
        if (!active) return;
        const msg =
          err instanceof Error
            ? err.message
            : "Could not load company list from backend.";
        setPoliciesWarning(msg);
      }
    }
    loadPolicies();
    return () => {
      active = false;
    };
  }, []);

  async function submitQuery(queryText: string) {
    const trimmed = queryText.trim();
    if (!trimmed) {
      setIsQuotaError(false);
      setErrorMessage("Please enter a question before submitting.");
      return;
    }

    setLoading(true);
    setErrorMessage(null);
    setIsQuotaError(false);
    setCopied(false);

    try {
      const data = await askQuestion({
        question: trimmed,
        company: selectedCompany || null,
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
          err instanceof Error
            ? err.message
            : "An unexpected error occurred while fetching the answer."
        );
      }
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    submitQuery(question);
  }

  function handleExampleClick(example: string) {
    setQuestion(example);
    submitQuery(example);
  }

  async function handleCopyAnswer() {
    if (!result?.answer) return;
    try {
      await navigator.clipboard.writeText(result.answer);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted browser contexts.
    }
  }

  const isNotFound = result?.answer.trim() === NOT_FOUND_TEXT;

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Ask Insurance Policy Assistant
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Query health and life insurance policy wordings with cited page-level evidence.
          </p>
        </div>

        {totalPolicies !== null && (
          <div className="inline-flex items-center gap-2 self-start rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 shadow-xs">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <span>
              {totalPolicies} policies · {companies.length} insurers ready
            </span>
          </div>
        )}
      </div>

      {/* Non-blocking warning if /api/policies could not load */}
      {policiesWarning && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
          <strong>Backend connection warning:</strong> {policiesWarning}
        </div>
      )}

      {/* Search & filter card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="md:col-span-4 lg:col-span-3">
              <label
                htmlFor="company-select"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500"
              >
                Insurer Filter
              </label>
              <select
                id="company-select"
                value={selectedCompany}
                onChange={(e) => setSelectedCompany(e.target.value)}
                disabled={loading}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-800 outline-none transition focus:border-[#0F766E] focus:bg-white focus:ring-2 focus:ring-[#0F766E]/20"
              >
                <option value="">All Companies</option>
                {companies.map((c) => (
                  <option key={c.company} value={c.company}>
                    {c.display_name} ({c.policy_count})
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-8 lg:col-span-9">
              <label
                htmlFor="question-input"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500"
              >
                Your Question
              </label>
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <input
                  id="question-input"
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  disabled={loading}
                  placeholder="e.g., What is the waiting period for pre-existing diseases?"
                  className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/20"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="btn-teal inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm whitespace-nowrap"
                >
                  {loading ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                      <span>Searching...</span>
                    </>
                  ) : (
                    <span>Ask Question</span>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Example question chips */}
          <div className="pt-1">
            <div className="mb-2 text-xs font-semibold text-slate-500">Try an example:</div>
            <div className="flex flex-wrap gap-2">
              {EXAMPLE_QUESTIONS.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  disabled={loading}
                  onClick={() => handleExampleClick(ex)}
                  className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-left text-xs font-medium text-slate-700 transition hover:border-[#0F766E]/40 hover:bg-[#F0FDFA] hover:text-[#0F766E] disabled:opacity-50"
                >
                  {ex}
                </button>
              ))}
            </div>
          </div>
        </form>
      </section>

      {/* Error & Quota (429) alerts */}
      {errorMessage && <ErrorAlert message={errorMessage} isQuota={isQuotaError} />}

      {/* Loading skeleton */}
      {loading && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm animate-pulse space-y-3">
            <div className="h-4 w-32 rounded bg-slate-200" />
            <div className="h-4 w-full rounded bg-slate-100" />
            <div className="h-4 w-5/6 rounded bg-slate-100" />
            <div className="h-4 w-2/3 rounded bg-slate-100" />
          </div>
          <div className="lg:col-span-5 space-y-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm animate-pulse space-y-2"
              >
                <div className="h-4 w-24 rounded bg-slate-200" />
                <div className="h-3 w-48 rounded bg-slate-100" />
                <div className="h-10 w-full rounded bg-slate-100" />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Result area */}
      {!loading && result && isNotFound && (
        <div className="rounded-2xl border border-slate-300 bg-slate-100 p-5 text-slate-700 shadow-xs">
          <div className="text-sm font-semibold text-slate-900">{NOT_FOUND_TEXT}</div>
          <p className="mt-1 text-xs text-slate-600">
            No matching answer was found in the indexed policies. Try naming the exact policy or
            switching the insurer filter to All Companies.
          </p>
        </div>
      )}

      {!loading && result && !isNotFound && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          {/* Answer card */}
          <section className="lg:col-span-7 rounded-2xl border border-slate-200 border-l-4 border-l-[#0F766E] bg-[#F0FDFA]/65 p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#0F766E]/15">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900">Answer</h2>
                <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#0F766E] border border-[#0F766E]/20">
                  {(result.latency_ms / 1000).toFixed(2)}s
                </span>
              </div>
              <button
                type="button"
                onClick={handleCopyAnswer}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:border-slate-300 hover:text-slate-900"
              >
                {copied ? "Copied" : "Copy"}
              </button>
            </div>

            <div className="mt-4 whitespace-pre-line text-sm leading-7 text-slate-800">
              {result.answer}
            </div>
          </section>

          {/* Source cards */}
          <section className="lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-sm font-bold uppercase tracking-wide text-slate-600">
                Retrieved Sources ({result.chunks.length})
              </h2>
            </div>
            {result.chunks.map((chunk, idx) => (
              <SourceCard
                key={`${chunk.file}-${chunk.page}-${idx}`}
                chunk={chunk}
                index={idx}
              />
            ))}
          </section>
        </div>
      )}
    </div>
  );
}
