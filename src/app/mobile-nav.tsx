import {
  ChevronRight,
  Ellipsis,
  NotepadText,
  Search,
  Settings2,
  Upload,
} from "lucide-react";
import type { AppTheme } from "@/domain/workspace";
import { appThemes } from "@/domain/workspace";
import type { Player } from "@/domain/preview";
import { Face } from "./avatar";
import { barPages, pages } from "./pages";
import { themeNames } from "./theme-menu";
import { Modal } from "./ui/modal";
import type { Page } from "./use-navigation";

/** The bottom bar of phones and tablets. Search is in the center. */
export function TabBar({
  page,
  go,
  search,
  more,
}: {
  page: Page;
  go: (page: Page) => void;
  search: () => void;
  more: () => void;
}) {
  const tabs = pages
    .filter(([name]) => barPages.includes(name))
    .map(([name, Icon]) => (
      <button
        key={name}
        aria-current={page === name ? "page" : undefined}
        onClick={() => go(name)}
      >
        <Icon />
        <span>{name}</span>
      </button>
    ));
  return (
    <nav className="tab-bar" aria-label="Main">
      {tabs.slice(0, 2)}
      <button className="tab-search" aria-label="Search" onClick={search}>
        <Search />
      </button>
      {tabs.slice(2)}
      <button
        aria-haspopup="dialog"
        aria-current={barPages.includes(page) ? undefined : "true"}
        onClick={more}
      >
        <Ellipsis />
        <span>More</span>
      </button>
    </nav>
  );
}

/** All that is not in the bottom bar: pages, profile, theme and settings. */
export function MorePanel({
  page,
  me,
  source,
  theme,
  saving,
  offline,
  go,
  profile,
  pickTheme,
  settings,
  backup,
  close,
}: {
  page: Page;
  me?: Player;
  /** Where the data comes from, e.g. "Sample data". */
  source: string;
  theme: AppTheme;
  saving: boolean;
  /** Themes and backups need the server. */
  offline: boolean;
  go: (page: Page) => void;
  profile: () => void;
  pickTheme: (theme: AppTheme) => void;
  settings: () => void;
  backup: () => void;
  close: () => void;
}) {
  const rest = [
    ...pages.filter(([name]) => !barPages.includes(name)),
    ["Reports", NotepadText] as const,
  ];
  return (
    <Modal title="More" close={close}>
      <div className="more-pages">
        {rest.map(([name, Icon]) => (
          <button
            key={name}
            aria-current={page === name ? "page" : undefined}
            onClick={() => go(name)}
          >
            <Icon />
            {name}
          </button>
        ))}
      </div>
      <div className="more-list">
        <button disabled={!me} onClick={profile}>
          <i className="avatar">
            <Face player={me} />
            {me?.name.slice(0, 1).toUpperCase() || "?"}
          </i>
          <span>
            <strong>{me?.name || "Guest"}</strong>
            <small>{source}</small>
          </span>
          <ChevronRight size={16} />
        </button>
        <div className="more-themes" role="group" aria-label="Theme">
          {appThemes.map((t) => (
            <button
              key={t}
              aria-pressed={t === theme}
              disabled={saving || offline}
              onClick={() => pickTheme(t)}
            >
              <i className={"theme-swatch " + t} aria-hidden />
              {themeNames[t]}
            </button>
          ))}
        </div>
        <button disabled={saving} onClick={settings}>
          <Settings2 />
          <span>Settings</span>
          <ChevronRight size={16} />
        </button>
        <button disabled={offline} onClick={backup}>
          <Upload />
          <span>Open backup</span>
          <ChevronRight size={16} />
        </button>
      </div>
    </Modal>
  );
}
