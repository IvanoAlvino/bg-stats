import type { Prisma } from "@prisma/client";
import { avatarVersion, type AvatarType } from "@/domain/avatar";
import { database } from "@/server/db";

export function readAvatar(uuid: string) {
  return database().avatar.findUnique({
    where: { playerUuid: uuid },
    select: { type: true, image: true },
  });
}

/** Saves the picture. Gives null if the library has no such player. */
export function saveAvatar(uuid: string, type: AvatarType, image: Uint8Array) {
  return database().$transaction(async (tx) => {
    if (!(await tx.player.findUnique({ where: { uuid }, select: { id: true } })))
      return null;
    const data = { type, image: new Uint8Array(image) };
    const row = await tx.avatar.upsert({
      where: { playerUuid: uuid },
      create: { playerUuid: uuid, ...data },
      update: data,
      select: { updatedAt: true },
    });
    return avatarVersion(row.updatedAt);
  });
}

export async function removeAvatar(uuid: string) {
  await database().avatar.deleteMany({ where: { playerUuid: uuid } });
}

/** Player uuid to picture version, for all saved pictures. */
export async function avatarVersions(tx: Prisma.TransactionClient) {
  const rows = await tx.avatar.findMany({
    select: { playerUuid: true, updatedAt: true },
  });
  return new Map(rows.map((r) => [r.playerUuid, avatarVersion(r.updatedAt)]));
}
