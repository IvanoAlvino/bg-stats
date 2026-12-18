export default function Loading() {
  return (
    <div className="shell">
      <main className="content col-span-full w-full" role="status">
        <p className="py-6">Loading library…</p>
        <section className="metrics" aria-hidden>
          {[1, 2, 3, 4].map((i) => (
            <article className="h-32" key={i} />
          ))}
        </section>
        <article className="h-80 mt-5" aria-hidden />
      </main>
    </div>
  );
}
