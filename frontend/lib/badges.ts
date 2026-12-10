const COMPANY_BADGE_MAP: Record<string, { label: string; className: string }> = {
  hdfcergo: {
    label: "HDFC ERGO",
    className: "bg-rose-100 text-rose-800 border-rose-200",
  },
  icicilombard: {
    label: "ICICI Lombard",
    className: "bg-orange-100 text-orange-800 border-orange-200",
  },
  lic: {
    label: "LIC",
    className: "bg-blue-100 text-blue-800 border-blue-200",
  },
  maxlife: {
    label: "Max Life",
    className: "bg-violet-100 text-violet-800 border-violet-200",
  },
  sbilife: {
    label: "SBI Life",
    className: "bg-sky-100 text-sky-800 border-sky-200",
  },
  sbi: {
    label: "SBI",
    className: "bg-cyan-100 text-cyan-800 border-cyan-200",
  },
  starhealth: {
    label: "Star Health",
    className: "bg-amber-100 text-amber-800 border-amber-200",
  },
  tataaig: {
    label: "Tata AIG",
    className: "bg-teal-100 text-teal-800 border-teal-200",
  },
};

const FALLBACK_PALETTE = [
  "bg-emerald-100 text-emerald-800 border-emerald-200",
  "bg-indigo-100 text-indigo-800 border-indigo-200",
  "bg-fuchsia-100 text-fuchsia-800 border-fuchsia-200",
];

export function getCompanyBadge(company: string): { label: string; className: string } {
  const key = company.trim().toLowerCase().replace(/\s+/g, "");
  if (COMPANY_BADGE_MAP[key]) {
    return COMPANY_BADGE_MAP[key];
  }

  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) % FALLBACK_PALETTE.length;
  }

  return {
    label: company.toUpperCase(),
    className: FALLBACK_PALETTE[Math.abs(hash) % FALLBACK_PALETTE.length],
  };
}
