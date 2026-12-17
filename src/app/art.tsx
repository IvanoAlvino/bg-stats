import type { Game } from "@/domain/preview";
import { useId } from "react";

const palettes = [
  ["#66ceca", "#ffde96", "#316879", "#072f38"],
  ["#dc4514", "#ffc54e", "#ac280e", "#431527"],
  ["#141222", "#af452c", "#ff6f37", "#290e16"],
  ["#89c3d6", "#fff0d9", "#458482", "#253951"],
  ["#79a8ed", "#f6db95", "#1767c8", "#11265a"],
  ["#294552", "#dcc289", "#326554", "#152c33"],
  ["#ffaa4f", "#fce2bc", "#c6482a", "#453231"],
  ["#37405c", "#dd975f", "#402628", "#101725"],
];
export function Art({ game }: { game: Game }) {
  const n = game.art ?? Math.abs(game.id) % 8;
  const [sky, light, mid, dark] = palettes[n];
  const id = useId();
  return (
    <svg viewBox="0 0 80 80" className="art" aria-hidden="true">
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor={sky} />
          <stop offset="1" stopColor={light} />
        </linearGradient>
        <radialGradient id={id + "r"} cx=".22" cy=".2" r=".75">
          <stop stopColor="#ffc275" />
          <stop offset=".5" stopColor={mid} />
          <stop offset="1" stopColor={dark} />
        </radialGradient>
      </defs>
      <rect width="80" height="80" fill={`url(#${id})`} />
      {n === 4 ? (
        <g transform="rotate(45 40 40)">
          {Array.from({ length: 25 }, (_, i) => (
            <g
              key={i}
              transform={`translate(${(i % 5) * 24 - 8} ${Math.floor(i / 5) * 24 - 8})`}
            >
              <rect
                x="-12"
                y="-12"
                width="24"
                height="24"
                fill={i % 2 ? light : mid}
                stroke="white"
              />
              <path
                d="M0 -12 Q0 0 12 0 Q0 0 0 12 Q0 0 -12 0 Q0 0 0 -12"
                fill={i % 2 ? mid : dark}
              />
              <circle r="3" fill="white" />
            </g>
          ))}
        </g>
      ) : n === 2 ? (
        <>
          <circle cx="45" cy="48" r="36" fill={`url(#${id}r)`} />
          <path
            d="M11 45l16 1 4-6 28-4-10 6 22 2-23 4-5 12-20-6Z"
            fill="#792314"
            opacity=".5"
          />
          <path d="M0 70l17-18 25 25 38-18v21H0" fill="#161922" />
        </>
      ) : n === 3 ? (
        <>
          <path d="M-5 67Q24 39 61 39L83 31 63 44 27 52Z" fill="#752c28" />
          <path d="M48 44Q14 39 11 4Q29 20 57 40L42 61 20 70Z" fill={dark} />
          <path d="M45 42 21 21 34 39Z" fill={light} />
          <circle cx="60" cy="39" r="1.5" fill="#fff" />
        </>
      ) : (
        <>
          <circle
            cx={n === 1 ? 40 : 55}
            cy="32"
            r={n === 1 ? 21 : 13}
            fill={light}
          />
          <path
            fill={mid}
            d={
              n === 1
                ? "M0 57Q31 54 74 31L80 50V80H0"
                : "M0 55L24 25 37 40 47 30 80 55V80H0"
            }
          />
          {n !== 1 && (
            <path
              d="M11 41 24 25 37 40 27 36 25 41 21 34Z"
              fill="#fff"
              opacity=".8"
            />
          )}
          <path d="M0 51Q32 57 80 76V80H0" fill={dark} />
          {n === 1 ? (
            <path d="M35 55l4-16h3l5 16h-5l-1 6-3-7Z" fill={dark} />
          ) : (
            Array.from({ length: 7 }, (_, i) => (
              <path
                key={i}
                transform={`translate(${i * 13} ${i % 2 ? 53 : 42})`}
                fill={dark}
                d="M0 0l-7 19h4l-8 12h8v9h6v-9h8L4 19h4Z"
              />
            ))
          )}
        </>
      )}
    </svg>
  );
}
