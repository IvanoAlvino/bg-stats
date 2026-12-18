import type { Game } from "@/domain/preview";
import { createContext, useContext, useId, useState } from "react";

// Settings › Show BGG cover images. Off keeps every request on this server.
export const Covers = createContext(true);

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
export function Art({ game, large }: { game: Game; large?: boolean }) {
  const covers = useContext(Covers);
  const src = large ? (game.image ?? game.thumb) : game.thumb;
  const [failed, setFailed] = useState<string>();
  if (covers && src && failed !== src)
    return (
      <img
        className="art cover-image"
        src={src}
        alt=""
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(src)}
      />
    );
  return <Generated game={game} />;
}

function Generated({ game }: { game: Game }) {
  // Derive the fallback from the stable identity, even after an import renumbers games.
  const seed = Array.from(game.uuid ?? game.name).reduce(
    (h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0,
    2166136261,
  );
  const n = game.art ?? seed % palettes.length;
  const [sky, light, mid, dark] = palettes[n];
  const id = useId();
  return (
    <svg
      viewBox="0 0 80 80"
      className="art"
      aria-hidden="true"
      style={
        game.art !== undefined && game.id < 8
          ? undefined
          : { filter: "hue-rotate(" + ((seed >>> 8) % 360) + "deg)" }
      }
    >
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
      {n === 5 ? (
        <>
          <circle cx="40" cy="33" r="23" fill={light} />
          <path
            d="M0 54 16 32 23 43 33 25 43 41 61 19 80 46V80H0Z"
            fill={mid}
          />
          <path
            d="M0 58H80V80H0ZM40 23l4 15h-8zM31 38h18v23H31zM25 42h5v19h-5zM50 42h5v19h-5z"
            fill={dark}
          />
          <path
            d="M38 52v-8a2 2 0 0 1 4 0v8zm-6 10h13l9 3H38l-10 4h26l14 7H23l18-4H16z"
            fill={light}
          />
        </>
      ) : n === 6 ? (
        <>
          {Array.from({ length: 12 }, (_, i) => (
            <path
              key={i}
              transform={"rotate(" + i * 30 + " 40 40)"}
              d="M40 40Q15 9 40 3Q64 9 40 40Z"
              fill={i % 2 ? dark : mid}
              stroke={light}
              strokeWidth="1.5"
            />
          ))}
          <circle cx="40" cy="40" r="11" fill={light} />
          <circle cx="40" cy="40" r="6" fill={dark} />
        </>
      ) : n === 7 ? (
        <>
          <circle cx="55" cy="23" r="13" fill={light} />
          <path d="M0 42Q37 36 80 44V80H0" fill={mid} />
          <path
            d="M5 43L19 37V24H24V16H32V30H37V10H45V27H52V33H62V38L80 41V46L0 47Z"
            fill={dark}
          />
          <path
            d="M0 48H80L13 51 77 56 7 61 80 66V80H0Z"
            fill={dark}
            opacity=".7"
          />
        </>
      ) : n === 4 ? (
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
