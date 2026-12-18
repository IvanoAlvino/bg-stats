import { database } from "./db";
import { storedTemplates, type ReportState } from "@/domain/templates";
export async function savedReports(): Promise<ReportState> {
  const { revision, templates } =
    await database().reportState.findUniqueOrThrow({ where: { id: 1 } });
  return { revision, templates: storedTemplates.parse(templates) };
}
