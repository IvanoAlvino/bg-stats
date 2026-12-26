"use client";
import { useEffect } from "react";

export default function Failure({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => console.error(error), [error]);
  return (
    <div className="shell">
      <article className="col-span-full m-auto" role="alert">
        <h1>Game Night Atlas did not load</h1>
        <p>An error stopped the app. Your library is not changed.</p>
        <p className="flex gap-4 mt-4">
          <button className="link" onClick={() => retry()}>
            Try again
          </button>
          <a className="link" href="/?fresh">
            Reload
          </a>
        </p>
      </article>
    </div>
  );
}
