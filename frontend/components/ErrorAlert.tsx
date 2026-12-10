export default function ErrorAlert({
  message,
  isQuota = false,
}: {
  message: string;
  isQuota?: boolean;
}) {
  if (isQuota) {
    return (
      <div
        role="alert"
        className="rounded-2xl border border-red-300 bg-red-50 p-5 text-red-900 shadow-xs"
      >
        <div className="flex items-start gap-3">
          <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-red-100 text-xs font-bold text-red-700">
            429
          </span>
          <div>
            <h2 className="text-sm font-bold">Gemini API Quota Reached</h2>
            <p className="mt-1 text-sm leading-relaxed text-red-800">{message}</p>
            <p className="mt-2 text-xs text-red-700">
              Tip: Free-tier daily quotas are shared per Google Cloud project and per model. Wait
              for reset, use an API key from a separate project in <code>.env</code>, or switch
              the model in <code>src/answer.py</code>.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="alert"
      className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 shadow-xs"
    >
      <span className="font-semibold">Error:</span> {message}
    </div>
  );
}
