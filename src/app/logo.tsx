// The app logo: a hexagonal game tile with a moon and a compass star. It uses
// the colors of the theme. icon.svg has the same shapes with fixed colors.
export function Logo() {
  return (
    <svg className="logo" viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient
          id="logo-tile"
          x1="12"
          y1="6"
          x2="52"
          y2="58"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="var(--brand-soft)" />
          <stop offset="1" stopColor="var(--brand)" />
        </linearGradient>
      </defs>
      <path
        d="M32 6L54.5 19V45L32 58L9.5 45V19Z"
        fill="url(#logo-tile)"
        stroke="url(#logo-tile)"
        strokeWidth="8"
        strokeLinejoin="round"
      />
      <g fill="var(--brand-ink)">
        <path d="M28.12 17.1A17 17 0 1 0 46.46 38.26A14 14 0 0 1 28.12 17.1Z" />
        <path d="M40 16L42.1 23.4L49.5 25.5L42.1 27.6L40 35L37.9 27.6L30.5 25.5L37.9 23.4Z" />
      </g>
    </svg>
  );
}
