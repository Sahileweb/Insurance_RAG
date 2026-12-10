"use client";

import { useState } from "react";
import { ChunkOut } from "@/lib/api";
import { getCompanyBadge } from "@/lib/badges";

export default function SourceCard({
  chunk,
  index,
  compact = false,
}: {
  chunk: ChunkOut;
  index: number;
  compact?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const badge = getCompanyBadge(chunk.company);
  const cleanText = chunk.text.replace(/\s+/g, " ").trim();
  const limit = compact ? 180 : 260;
  const isLong = cleanText.length > limit;
  const displaySnippet =
    expanded || !isLong ? cleanText : `${cleanText.slice(0, limit)}...`;

  return (
    <article
      className={`source-card rounded-2xl border border-slate-200 bg-white shadow-sm ${
        compact ? "p-3.5" : "p-4"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.className}`}
          >
            {badge.label}
          </span>
          <span className="text-xs font-medium text-slate-500">Source #{index + 1}</span>
        </div>
        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
          Score {chunk.score.toFixed(4)}
        </span>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-600">
        <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700 break-all">
          {chunk.file}
        </code>
        <span className="font-semibold text-slate-700">Page {chunk.page}</span>
      </div>

      <p className="mt-2 text-xs leading-relaxed text-slate-600">{displaySnippet}</p>

      {isLong && (
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="mt-1.5 text-xs font-semibold text-[#0F766E] hover:text-[#115E59]"
        >
          {expanded ? "Show less" : "Read full excerpt"}
        </button>
      )}
    </article>
  );
}
