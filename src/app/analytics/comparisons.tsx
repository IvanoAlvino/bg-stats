import {
  appearances,
  comparison,
  cooperative,
  groupBy,
  mission,
  type Contest,
} from "@/domain/contests";
import type { Play, Player } from "@/domain/preview";
import { LinkTo, useExplorer } from "../explorer/shared";
import { StatRow } from "../ui";
import { DataTable } from "../ui/table";
import { Evidence, Person, Table, useFormat } from "./shared";

export function Rivalries({ contests }: { contests: Contest[] }) {
  const { view, update } = useExplorer(),
    { percent } = useFormat();
  const ranked = contests.filter((c) => !c.reason);
  const people = [
    ...groupBy(appearances(ranked), (r) => r.member.player.id).values(),
  ]
    .sort((a, b) => b.length - a.length)
    .map((g) => g[0].member.player);
  if (!people.length)
    return <article>No ranked opponents in this selection.</article>;
  if (
    view.focusPlayer !== undefined &&
    !people.some((p) => p.id === view.focusPlayer)
  )
    return (
      <article>
        No ranked opponents for this player in the current selection.{" "}
        <button
          className="link"
          onClick={() =>
            update({ focusPlayer: undefined, opponent: undefined })
          }
        >
          Compare other players
        </button>
      </article>
    );
  const a = people.find((p) => p.id === view.focusPlayer) ?? people[0];
  const others = people.filter((p) => p.id !== a.id);
  const b =
    others.find((p) => p.id === view.opponent) ??
    others.find((p) => comparison(ranked, a, p).meetings.length) ??
    others[0];
  const match = comparison(ranked, a, b);
  const pair = (x: Player, y: Player) =>
    update({ focusPlayer: x.id, opponent: y.id });
  // Bound the matrix while keeping every player available through both selectors.
  const visible = people.slice(0, 10);
  for (const p of [a, b]) if (!visible.includes(p)) visible.push(p);
  return (
    <>
      <article>
        <div className="toolbar">
          <Person
            label="First player"
            people={people}
            value={a.id}
            set={(focusPlayer) => update({ focusPlayer, opponent: undefined })}
          />{" "}
          vs{" "}
          <Person
            label="Opponent"
            people={others}
            value={b.id}
            set={(opponent) => update({ opponent })}
          />
        </div>
        {match.meetings.length ? (
          <>
            <div className="a-duel">
              <b>
                {a.name} · {percent(match.rate)}
              </b>
              <b>
                {percent(1 - match.rate!)} · {b.name}
              </b>
            </div>
            <div className="a-split">
              <i style={{ flex: match.ahead }} />
              <i style={{ flex: match.ties }} />
              <i style={{ flex: match.behind }} />
            </div>
            <div className="a-duel">
              <span>
                {match.ahead} ahead · {match.ties} tied · {match.behind} behind
              </span>
              <Evidence rows={match.meetings} title={a.name + " vs " + b.name}>
                View {match.meetings.length} meetings →
              </Evidence>
            </div>
          </>
        ) : (
          <p>No ranked meetings on opposing sides.</p>
        )}
      </article>
      <article className="a-matrix">
        <h2>Head-to-head results</h2>
        <p>
          Each row shows how often that player finished ahead of the column
          opponent. Ties count half. Select a cell to compare their meetings.{" "}
          {people.length > 10 &&
            "Showing the ten most active players plus your selection."}
        </p>
        <Table
          name="Opponent matrix"
          labels={["Player", ...visible.map((p) => p.name)]}
        >
          {visible.map((x) => (
            <tr key={x.id}>
              <th>{x.name}</th>
              {visible.map((y) => {
                if (x === y) return <td key={y.id} />;
                const { rate, meetings } = comparison(ranked, x, y);
                return (
                  <td key={y.id}>
                    {rate === undefined ? (
                      "—"
                    ) : (
                      <button
                        style={{
                          background:
                            "color-mix(in srgb, var(--accent) " +
                            (8 + rate * 38) +
                            "%, var(--surface))",
                        }}
                        aria-label={
                          x.name +
                          " versus " +
                          y.name +
                          " · " +
                          percent(rate) +
                          " over " +
                          meetings.length
                        }
                        aria-pressed={x === a && y === b}
                        onClick={() => pair(x, y)}
                      >
                        {percent(rate)}
                        <small>{meetings.length}</small>
                      </button>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </Table>
      </article>
    </>
  );
}

export function Missions({ plays }: { plays: Play[] }) {
  const { percent } = useFormat();
  if (!plays.length)
    return <article>No cooperative plays in this selection.</article>;
  const keys = [
    ["Game", (p: Play) => String(p.game.id), (p: Play) => p.game.name],
    [
      "Party",
      (p: Play) =>
        p.players.some((r) => r.anonymous) || !p.players.length
          ? "?"
          : p.players
              .map((r) => r.id)
              .sort()
              .join("/"),
      (p: Play) =>
        p.players.some((r) => r.anonymous) || !p.players.length
          ? "Unknown"
          : p.players
              .map((r) => r.name)
              .sort()
              .join(" + "),
    ],
  ] as const;
  return (
    <>
      <StatRow
        stats={(
          [
            ["Attempts", plays],
            ["Successes", plays.filter((p) => mission(p))],
            ["Losses", plays.filter((p) => mission(p) === false)],
            ["Unknown", plays.filter((p) => mission(p) === undefined)],
          ] as const
        ).map(([label, rows]) => ({
          label,
          value: <Evidence rows={rows} title={label} />,
        }))}
      />
      {keys.map(([title, key, label]) => (
        <article key={title}>
          <h2>By {title.toLowerCase()}</h2>
          <DataTable
            name={title}
            rows={[...groupBy(plays, key)].map(([id, rows]) => {
              const r = cooperative(rows);
              return {
                id,
                rows,
                r,
                name: label(rows[0]),
                rate:
                  r.wins + r.losses ? r.wins / (r.wins + r.losses) : undefined,
              };
            })}
            rowKey={(x) => x.id}
            columns={[
              {
                label: title,
                sort: (x) => x.name,
                // The game, or each player of the party, opens its page.
                cell: (x) =>
                  title === "Game" ? (
                    <LinkTo kind="games" item={x.rows[0].game} />
                  ) : x.id === "?" ? (
                    x.name
                  ) : (
                    [...x.rows[0].players]
                      .sort((a, b) => (a.name < b.name ? -1 : 1))
                      .map((player, i) => (
                        <span key={player.id}>
                          {i > 0 && " + "}
                          <LinkTo kind="players" item={player} />
                        </span>
                      ))
                  ),
              },
              {
                label: "Success rate",
                sort: (x) => x.rate,
                cell: (x) => percent(x.rate),
              },
              { label: "Won", sort: (x) => x.r.wins, cell: (x) => x.r.wins },
              {
                label: "Lost",
                sort: (x) => x.r.losses,
                cell: (x) => x.r.losses,
              },
              {
                label: "Unknown",
                sort: (x) => x.r.unknown,
                cell: (x) => x.r.unknown,
              },
              {
                label: "Best streak",
                sort: (x) => x.r.best,
                cell: (x) => x.r.best,
              },
              {
                label: "Attempts",
                sort: (x) => x.rows.length,
                cell: (x) => <Evidence rows={x.rows} title={x.name} />,
              },
            ]}
          />
        </article>
      ))}
    </>
  );
}
