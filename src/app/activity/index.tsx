import { Switch, useExplorer } from "../explorer/shared";
import { Calendar } from "./calendar";
import { Sessions } from "./sessions";
import { Groups, Memories, Streaks } from "./trends";
import "./style.css";

export default function Activity() {
  const { view, update } = useExplorer();
  const section = view.section;
  return (
    <div className="detail-stack activity">
      <Switch
        name="Activity view"
        options={["Calendar", "Sessions", "Groups", "Streaks", "Memories"]}
        selected={section}
        set={(next) => {
          if (next !== section)
            update({ section: next, query: "", sessionPlay: undefined });
        }}
      />
      {section === "Sessions" ? (
        <Sessions />
      ) : section === "Groups" ? (
        <Groups />
      ) : section === "Streaks" ? (
        <Streaks />
      ) : section === "Memories" ? (
        <Memories />
      ) : (
        <Calendar />
      )}
    </div>
  );
}
