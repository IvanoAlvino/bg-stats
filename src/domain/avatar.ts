export const avatarTypes = ["image/webp", "image/jpeg"] as const;
export type AvatarType = (typeof avatarTypes)[number];
/** The largest picture that the server accepts, in bytes. */
export const avatarLimit = 262144;

const starts = (bytes: Uint8Array, at: number, text: string) =>
  bytes.length >= at + text.length &&
  [...text].every((c, i) => bytes[at + i] === c.charCodeAt(0));

/** The image type that the first bytes show, or null for other data. */
export function imageType(bytes: Uint8Array): AvatarType | null {
  if (starts(bytes, 0, "RIFF") && starts(bytes, 8, "WEBP")) return "image/webp";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    return "image/jpeg";
  return null;
}
/** Changes with each upload, so that a browser does not show an old picture. */
export const avatarVersion = (updatedAt: Date) =>
  updatedAt.getTime().toString(36);
export const avatarUrl = (uuid: string, version: string) =>
  `/api/players/${uuid}/avatar?v=${version}`;
/** The largest square in the center of an image. */
export function cropBox(width: number, height: number) {
  const size = Math.min(width, height);
  return {
    x: Math.floor((width - size) / 2),
    y: Math.floor((height - size) / 2),
    size,
  };
}
