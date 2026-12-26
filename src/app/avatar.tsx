"use client";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { Camera } from "lucide-react";
import { avatarUrl, cropBox } from "@/domain/avatar";
import type { Player } from "@/domain/preview";
import { ownChange, useOffline } from "./offline";

// Pictures that changed after the page loaded: player uuid to the new
// version, or null for a picture that was removed.
const changes = new Map<string, string | null>();
const listeners = new Set<() => void>();
function listen(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
function change(uuid: string, version: string | null) {
  changes.set(uuid, version);
  listeners.forEach((l) => l());
}
/** The address of the picture of a player, if the player has one. */
function usePicture(player?: Player) {
  const uuid = player?.uuid;
  const changed = useSyncExternalStore(
    listen,
    () => (uuid ? changes.get(uuid) : undefined),
    () => undefined,
  );
  const version = changed === undefined ? player?.avatar : changed;
  return uuid && version ? avatarUrl(uuid, version) : undefined;
}

/** The picture of a player, or nothing for a player without one. */
export function Face({ player }: { player?: Player }) {
  const src = usePicture(player);
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img alt="" src={src} loading="lazy" /> : null;
}
/** The name of a player, after the picture if the player has one. */
export function PlayerName({
  player,
  children,
}: {
  player: Player;
  children?: ReactNode;
}) {
  return (
    <span className="player-name">
      <Face player={player} />
      {children ?? player.name}
    </span>
  );
}
/** The picture of a player, or the first letter of the name. */
export function PlayerAvatar({ player }: { player: Player }) {
  const src = usePicture(player);
  return (
    <i className="avatar">
      {src ? <Face player={player} /> : player.name.slice(0, 1)}
    </i>
  );
}

const side = 256;
/** A square picture of 256 px, as WebP or as JPEG in browsers without WebP. */
async function shrink(file: File) {
  const image = await createImageBitmap(file, {
    imageOrientation: "from-image",
  });
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = side;
    const pen = canvas.getContext("2d")!;
    pen.fillStyle = "#fff";
    pen.fillRect(0, 0, side, side);
    pen.imageSmoothingQuality = "high";
    const { x, y, size } = cropBox(image.width, image.height);
    pen.drawImage(image, x, y, size, size, 0, 0, side, side);
    const encode = (type: string) =>
      new Promise<Blob | null>((done) => canvas.toBlob(done, type, 0.85));
    const webp = await encode("image/webp");
    // A browser that cannot write WebP gives a PNG instead.
    const blob = webp?.type === "image/webp" ? webp : await encode("image/jpeg");
    if (!blob) throw new Error("No image");
    return blob;
  } finally {
    image.close();
  }
}

/** The avatar of a player, with controls to upload and remove a picture. */
export function AvatarEditor({
  player,
  editable,
}: {
  player: Player;
  editable: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const shown = usePicture(player);
  const { uuid } = player;
  const { offline } = useOffline();
  if (!editable || !uuid || offline) return <PlayerAvatar player={player} />;
  const address = `/api/players/${uuid}/avatar`;
  async function send(request: () => Promise<Response>) {
    setBusy(true);
    setError("");
    try {
      const response = await request();
      if (!response.ok) throw new Error("Rejected");
      change(uuid!, (await response.json()).avatar ?? null);
      ownChange();
    } catch {
      setError("The picture was not saved. Try again.");
    } finally {
      setBusy(false);
    }
  }
  async function upload(file: File) {
    let body: Blob;
    try {
      body = await shrink(file);
    } catch {
      setError("This file is not an image that the browser can read.");
      return;
    }
    await send(() =>
      fetch(address, {
        method: "PUT",
        headers: { "Content-Type": body.type },
        body,
      }),
    );
  }
  return (
    <div className="avatar-edit" aria-busy={busy}>
      <label title="Change picture">
        <input
          className="sr-only"
          type="file"
          accept="image/*"
          aria-label={`Change picture of ${player.name}`}
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            // Clear the field so that the same file can be selected again.
            e.target.value = "";
            if (file) void upload(file);
          }}
        />
        <PlayerAvatar player={player} />
        <span aria-hidden>
          <Camera size={18} />
        </span>
      </label>
      {shown && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void send(() => fetch(address, { method: "DELETE" }))}
        >
          Remove picture
        </button>
      )}
      {error && <small role="alert">{error}</small>}
    </div>
  );
}
