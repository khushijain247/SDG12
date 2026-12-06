'use client';

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="min-h-dvh grid place-items-center px-4">
      <div className="card max-w-md text-center space-y-3">
        <h1 className="text-2xl">Something went wrong</h1>
        <p className="text-sm text-bark/80">The page hit an unexpected error. Your data is safe.</p>
        <div className="flex justify-center gap-3">
          <button className="btn-primary" onClick={() => reset()}>Try again</button>
          <a href="/" className="btn-ghost">Home</a>
        </div>
      </div>
    </main>
  );
}
