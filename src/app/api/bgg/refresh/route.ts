import { editCatalog } from "@/server/bgg/service";
export function POST(request: Request) {
  return editCatalog(request, "refresh");
}
