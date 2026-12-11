export function Denied() {
  return (
    <main className="gala-bg grain flex min-h-dvh flex-col items-center justify-center gap-4 p-8 text-center">
      <div className="text-6xl">🚫</div>
      <h1 className="font-display text-4xl italic text-gold">Acá no, maestro</h1>
      <p className="max-w-sm text-muted">
        Esta parte es solo para la organización. Si sos de la organización, te falta la clave en
        el link (<code className="text-ivory">?key=…</code>).
      </p>
    </main>
  );
}

export function Loading({ label = "Cargando la alfombra roja…" }: { label?: string }) {
  return (
    <main className="gala-bg flex min-h-dvh flex-col items-center justify-center gap-5 p-8">
      <div className="h-12 w-12 animate-spin rounded-full border-2 border-gold/20 border-t-gold" />
      <p className="font-display text-xl italic text-muted">{label}</p>
    </main>
  );
}

export function ErrorScreen({ message }: { message: string }) {
  return (
    <main className="gala-bg flex min-h-dvh flex-col items-center justify-center gap-4 p-8 text-center">
      <div className="text-6xl">🫠</div>
      <h1 className="font-display text-3xl italic text-gold">Se nos cayó el telón</h1>
      <p className="max-w-sm text-muted">{message}</p>
      <button
        onClick={() => location.reload()}
        className="btn-gold mt-2 min-h-12 rounded-full px-6 font-semibold"
      >
        Reintentar
      </button>
    </main>
  );
}
