"use client";

/**
 * Last-resort boundary for errors in the root layout itself. It replaces the whole
 * document, so it cannot rely on global CSS or providers: styles are inline.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "grid",
          placeItems: "center",
          fontFamily: "system-ui, sans-serif",
          background: "#0b0d12",
          color: "#f5f6fa",
        }}
      >
        <main role="alert" style={{ textAlign: "center", padding: 24 }}>
          <h1 style={{ fontSize: 20, fontWeight: 600 }}>ADNOVA is temporarily unavailable</h1>
          <p style={{ color: "#949bac" }}>Please try again in a moment.</p>
          {error.digest === undefined ? null : (
            <p style={{ color: "#949bac", fontFamily: "monospace", fontSize: 12 }}>
              Reference: {error.digest}
            </p>
          )}
          <button
            type="button"
            onClick={reset}
            style={{
              marginTop: 16,
              padding: "8px 16px",
              borderRadius: 8,
              border: 0,
              background: "#635bff",
              color: "#fff",
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
