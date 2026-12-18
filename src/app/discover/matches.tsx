import type { Game } from "@/domain/preview";
import { catalog } from "@/domain/workspace";
import { useExplorer } from "../explorer/shared";
import { Table } from "../analytics/shared";
import { CatalogPanel, Match, useCatalog, type Catalog } from "./catalog";
import "./style.css";

// Games › BGG matches: every title at once.
export default function Matches() {
  const { library } = useExplorer();
  const data = useCatalog();
  return (
    <div className="detail-stack discovery">
      <CatalogPanel
        games={library.games ?? catalog(library).games}
        catalog={data}
      />
    </div>
  );
}

// Game page: the same editor for one title.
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
