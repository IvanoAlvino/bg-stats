import type { Game } from "@/domain/preview";
import { useExplorer } from "../explorer/shared";
import { Table } from "../analytics/shared";
import { Match, type Catalog } from "./catalog";
import "./style.css";

// Game page: the BGG match editor for one title.
export function GameMatch({ game, data }: { game: Game; data: Catalog }) {
  const { revision } = useExplorer();
  return (
    <article className="discovery">
      <h2>BoardGameGeek</h2>
      <p>
        {revision
          ? "Check the title and year before you change the public BGG ID. Corrections stay on this server and follow the game across imports."
          : "Manual matches are available for libraries saved on your server."}
      </p>
      {data.message && <p role="status">{data.message}</p>}
      <Table
        name="BGG match"
        labels={[
          "Game",
          "Imported ID",
          "Local match",
          "Status",
          "BGG rank",
          "Actions",
        ]}
      >
        <Match
          game={game}
          catalog={data}
          record={data.data.records.find((r) => r.uuid === game.uuid)}
        />
      </Table>
    </article>
  );
}
