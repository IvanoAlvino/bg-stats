const pips = [
  [25.5, 18.5],
  [38.5, 18.5],
  [32, 25],
  [25.5, 31.5],
  [38.5, 31.5],
];

// The app logo: a map pin with a die. It uses the colors of the theme.
// icon.svg has the same shapes with fixed colors.
export function Logo() {
  return (
    <svg className="logo" viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient
          id="logo-pin"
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
        d="M32 61C24 50 9 40 9 25A23 23 0 0 1 55 25C55 40 40 50 32 61Z"
        fill="url(#logo-pin)"
      />
      <rect x="19" y="12" width="26" height="26" rx="6" fill="var(--brand-ink)" />
      <g fill="var(--brand)">
        {pips.map(([x, y]) => (
          <circle key={x + "," + y} cx={x} cy={y} r="2.9" />
        ))}
      </g>
    </svg>
  );
}
