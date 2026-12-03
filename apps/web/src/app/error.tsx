'use client';

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="gate">
      <section className="gate__file" role="alert">
        <header className="gate__header">
          <h1 className="gate__title">Velvet Noir</h1>
          <p className="gate__sub">
            The floor hit an unexpected fault{error.message ? `: ${error.message}` : '.'}
          </p>
        </header>
        <div className="gate__actions">
          <button type="button" className="btn btn--primary" onClick={reset}>
            Return to Floor
          </button>
          <button type="button" className="btn" onClick={() => window.location.reload()}>
            Reload Page
          </button>
        </div>
      </section>
    </main>
  );
}
