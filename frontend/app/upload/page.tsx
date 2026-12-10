"use client";

import { DragEvent, FormEvent, useCallback, useEffect, useRef, useState } from "react";
import ErrorAlert from "@/components/ErrorAlert";
import {
  CompanyOption,
  PolicyOut,
  deletePolicy,
  getPolicies,
  uploadPolicy,
} from "@/lib/api";
import { getCompanyBadge } from "@/lib/badges";

type SourceFilter = "all" | "original" | "uploaded";

export default function UploadPage() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [policies, setPolicies] = useState<PolicyOut[]>([]);
  const [companies, setCompanies] = useState<CompanyOption[]>([]);
  const [loadingList, setLoadingList] = useState<boolean>(true);
  const [listError, setListError] = useState<string | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [companyName, setCompanyName] = useState<string>("");
  const [dragActive, setDragActive] = useState<boolean>(false);
  const [uploading, setUploading] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);

  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const refreshPolicies = useCallback(async () => {
    setLoadingList(true);
    try {
      const data = await getPolicies();
      setPolicies(data.policies);
      setCompanies(data.companies);
      setListError(null);
    } catch (err) {
      setListError(
        err instanceof Error ? err.message : "Could not load policies from database."
      );
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function initLoad() {
      try {
        const data = await getPolicies();
        if (!active) return;
        setPolicies(data.policies);
        setCompanies(data.companies);
        setListError(null);
      } catch (err) {
        if (!active) return;
        setListError(
          err instanceof Error ? err.message : "Could not load policies from database."
        );
      } finally {
        if (active) setLoadingList(false);
      }
    }
    initLoad();
    return () => {
      active = false;
    };
  }, []);

  function acceptFile(file: File | undefined | null) {
    setUploadError(null);
    setUploadSuccess(null);
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setUploadError("Please select a valid .pdf file.");
      return;
    }
    setSelectedFile(file);
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragActive(false);
    acceptFile(e.dataTransfer.files?.[0]);
  }

  async function handleUpload(e: FormEvent) {
    e.preventDefault();
    setUploadError(null);
    setUploadSuccess(null);

    if (!selectedFile) {
      setUploadError("Please choose a PDF file to upload.");
      return;
    }
    const cleanCompany = companyName.trim();
    if (!cleanCompany) {
      setUploadError("Please enter a company / insurer name.");
      return;
    }

    setUploading(true);
    try {
      const res = await uploadPolicy(selectedFile, cleanCompany);
      setUploadSuccess(res.message);
      setSelectedFile(null);
      setCompanyName("");
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      await refreshPolicies();
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Upload failed. Check backend logs."
      );
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(doc: PolicyOut) {
    setUploadError(null);
    setUploadSuccess(null);
    setDeletingId(doc.id);
    try {
      await deletePolicy(doc.id);
      setUploadSuccess(`Removed uploaded policy "${doc.file_name}" from ChromaDB and PostgreSQL.`);
      await refreshPolicies();
    } catch (err) {
      setListError(
        err instanceof Error ? err.message : "Failed to delete uploaded policy."
      );
    } finally {
      setDeletingId(null);
    }
  }

  const filteredPolicies = policies.filter((p) => {
    if (sourceFilter !== "all" && p.source !== sourceFilter) return false;
    if (!searchTerm.trim()) return true;
    const q = searchTerm.trim().toLowerCase();
    return (
      p.display_name.toLowerCase().includes(q) ||
      p.policy_name.toLowerCase().includes(q) ||
      p.file_name.toLowerCase().includes(q) ||
      p.company.toLowerCase().includes(q)
    );
  });

  const totalChunks = policies.reduce((sum, p) => sum + p.chunk_count, 0);
  const uploadedCount = policies.filter((p) => p.source === "uploaded").length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Upload & Manage Policy PDFs
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Index new policy brochures or wordings into ChromaDB, BM25, and PostgreSQL.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 self-start rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 shadow-xs">
          <span className="h-2 w-2 rounded-full bg-[#0F766E]" />
          <span>
            {policies.length} policies · {totalChunks} chunks ({uploadedCount} uploaded)
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Upload form */}
        <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">Add a New Policy PDF</h2>
          <p className="mt-1 text-xs text-slate-500">
            Uploaded PDFs are tagged as <code>uploaded</code> so benchmark evaluation remains isolated.
          </p>

          <form onSubmit={handleUpload} className="mt-4 space-y-4">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`cursor-pointer rounded-2xl border-2 border-dashed p-6 text-center transition ${
                dragActive
                  ? "border-[#0F766E] bg-[#F0FDFA]"
                  : "border-slate-300 bg-slate-50/70 hover:border-[#0F766E]/60 hover:bg-[#F0FDFA]/40"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                disabled={uploading}
                onChange={(e) => acceptFile(e.target.files?.[0])}
                className="hidden"
              />
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#0F766E] shadow-xs border border-slate-200">
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 16V4" />
                  <path d="m7 9 5-5 5 5" />
                  <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
                </svg>
              </div>
              {selectedFile ? (
                <div className="mt-3">
                  <div className="text-sm font-semibold text-slate-900 break-all">
                    {selectedFile.name}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500">
                    {(selectedFile.size / 1024).toFixed(1)} KB · Click to replace
                  </div>
                </div>
              ) : (
                <div className="mt-3">
                  <div className="text-sm font-semibold text-slate-800">
                    Drop PDF here or click to browse
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    Selectable-text PDF policy wordings or brochures
                  </div>
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="upload-company"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500"
              >
                Company / Insurer Name
              </label>
              <input
                id="upload-company"
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                disabled={uploading}
                placeholder="e.g., Bajaj Allianz"
                className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/20"
              />
              {companies.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {companies.slice(0, 6).map((c) => (
                    <button
                      key={c.company}
                      type="button"
                      disabled={uploading}
                      onClick={() => setCompanyName(c.display_name)}
                      className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 hover:border-[#0F766E]/40 hover:text-[#0F766E]"
                    >
                      {c.display_name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={uploading}
              className="btn-teal w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm"
            >
              {uploading ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                  <span>Parsing & Indexing PDF...</span>
                </>
              ) : (
                <span>Upload & Index Policy</span>
              )}
            </button>
          </form>

          {uploadSuccess && (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-medium text-emerald-800">
              {uploadSuccess}
            </div>
          )}

          {uploadError && (
            <div className="mt-4">
              <ErrorAlert message={uploadError} />
            </div>
          )}
        </section>

        {/* Indexed policies catalog */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-base font-bold text-slate-900">Indexed Policy Catalog</h2>

            <div className="flex flex-wrap items-center gap-1.5">
              {(["all", "original", "uploaded"] as SourceFilter[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setSourceFilter(tab)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition ${
                    sourceFilter === tab
                      ? "bg-[#0F766E] text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filter by insurer, policy name, or filename..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-[#0F766E] focus:bg-white focus:ring-2 focus:ring-[#0F766E]/20"
          />

          {listError && <ErrorAlert message={listError} />}

          {loadingList ? (
            <div className="space-y-2.5 animate-pulse">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-16 rounded-xl bg-slate-100" />
              ))}
            </div>
          ) : filteredPolicies.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
              No policies match the current filter.
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredPolicies.map((doc) => {
                const badge = getCompanyBadge(doc.company);
                const isUploaded = doc.source === "uploaded";
                return (
                  <div
                    key={doc.id}
                    className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-slate-200 bg-white p-3.5 transition hover:border-slate-300"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                        <span className="text-sm font-semibold text-slate-900 truncate">
                          {doc.policy_name}
                        </span>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                            isUploaded
                              ? "bg-teal-50 text-[#0F766E] border border-[#0F766E]/20"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {doc.source}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700 break-all">
                          {doc.file_name}
                        </code>
                        <span>· {doc.chunk_count} chunks</span>
                      </div>
                    </div>

                    {isUploaded && (
                      <button
                        type="button"
                        disabled={deletingId === doc.id}
                        onClick={() => handleDelete(doc)}
                        className="self-start sm:self-center rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-50"
                      >
                        {deletingId === doc.id ? "Removing..." : "Delete"}
                      </button>
                    )}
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
