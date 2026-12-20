import { z } from "zod";
import {
  avatarLimit,
  avatarTypes,
  imageType,
  type AvatarType,
} from "@/domain/avatar";
import { readAvatar, removeAvatar, saveAvatar } from "@/server/avatars";
import { sameOrigin } from "@/server/origin";
import { reply } from "@/server/reply";

type Context = { params: Promise<{ uuid: string }> };
const unavailable = () => reply({ error: "Avatar unavailable" }, 503);

async function player({ params }: Context) {
  const { uuid } = await params;
  return z.guid().safeParse(uuid).success ? uuid : null;
}
const invalid = () => reply({ error: "Invalid player" }, 400);

export async function GET(_: Request, context: Context) {
  const uuid = await player(context);
  if (!uuid) return invalid();
  try {
    const row = await readAvatar(uuid);
    if (!row) return reply({ error: "No picture" }, 404);
    return new Response(new Uint8Array(row.image), {
      headers: {
        "Content-Type": row.type,
        // The address changes with each upload, so the reply can stay cached.
        "Cache-Control": "private, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return unavailable();
  }
}

export async function PUT(request: Request, context: Context) {
  const uuid = await player(context);
  if (!uuid) return invalid();
  if (!sameOrigin(request)) return reply({ error: "Origin rejected" }, 403);
  const type = request.headers.get("content-type")?.split(";")[0];
  if (!avatarTypes.includes(type as AvatarType))
    return reply({ error: "Expected a WebP or JPEG image" }, 415);
  const large = () => reply({ error: "Expected a small image" }, 413);
  if (Number(request.headers.get("content-length") ?? Infinity) > avatarLimit)
    return large();
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (!bytes.length || bytes.length > avatarLimit) return large();
  if (imageType(bytes) !== type) return reply({ error: "Invalid image" }, 422);
  try {
    const avatar = await saveAvatar(uuid, type as AvatarType, bytes);
    return avatar
      ? reply({ avatar })
      : reply({ error: "Player unavailable" }, 404);
  } catch {
    return unavailable();
  }
}

export async function DELETE(request: Request, context: Context) {
  const uuid = await player(context);
  if (!uuid) return invalid();
  if (!sameOrigin(request)) return reply({ error: "Origin rejected" }, 403);
  try {
    await removeAvatar(uuid);
    return reply({ avatar: null });
  } catch {
    return unavailable();
  }
}
