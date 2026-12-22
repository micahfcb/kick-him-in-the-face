/** Small line icons shared by every screen. Unknown names draw the speaker. */
export function Icon({ name }: { name: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="28"
      height="28"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {name === "bolt" ? (
        <path
          d="m13 2-9 12h7l-1 8L21 9h-8z"
          fill="currentColor"
          stroke="none"
        />
      ) : name === "switch" ? (
        <path d="M21 4v6h-6M20.5 10a8.5 8.5 0 1 0-1.5 7" />
      ) : name === "fast" ? (
        <path
          d="m4 5 8 7-8 7zm9 0 8 7-8 7z"
          fill="currentColor"
          stroke="none"
        />
      ) : name === "play" ? (
        <path fill="currentColor" stroke="none" d="m7 3 15 9-15 9z" />
      ) : name === "pause" ? (
        <>
          <path d="M8 5v14M16 5v14" />
        </>
      ) : name === "close" ? (
        <path d="m6 6 12 12M18 6 6 18" />
      ) : name === "help" ? (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M9 9a3 3 0 0 1 6 0c0 2-3 2-3 5m0 3h.01" />
        </>
      ) : name === "mute" ? (
        <>
          <path d="M11 4 6 8H2v8h4l5 4zM16 9l6 6m0-6-6 6" />
        </>
      ) : (
        <>
          <path d="M11 4 6 8H2v8h4l5 4zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14" />
        </>
      )}
    </svg>
  );
}
