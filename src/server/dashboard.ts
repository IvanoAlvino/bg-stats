import { database } from "./db";
import {
  dashboardSchema,
  initialDashboard,
  type Snapshot,
} from "@/domain/layout";

export async function savedDashboard(sample: boolean): Promise<Snapshot> {
  const state = await database().dashboardState.findUniqueOrThrow({
    where: { id: sample ? 1 : 2 },
  });
  return {
    revision: state.revision,
    data:
      state.data === null
        ? initialDashboard().data
        : dashboardSchema.parse(state.data),
  };
}
