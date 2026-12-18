import { readCatalog, editCatalog } from "@/server/bgg/service";
export const GET = readCatalog;
export function PUT(request: Request) {
  return editCatalog(request, "match");
}
