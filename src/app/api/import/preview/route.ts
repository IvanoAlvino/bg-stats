import { importFile } from "@/server/import-http";
export function POST(request: Request) {
  return importFile(request, false);
}
