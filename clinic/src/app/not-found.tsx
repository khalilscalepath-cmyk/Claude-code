export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-reading flex-col justify-center gap-4 px-5 py-16">
      <p className="text-sm text-ink-muted">Page not found</p>
      <h1 className="font-display text-4xl text-ink">This link isn’t working.</h1>
      <p className="text-lg text-ink-muted">
        Check the link in your text or email. If you were trying to book or change a visit, call the
        clinic and they’ll sort it out with you.
      </p>
    </main>
  );
}
