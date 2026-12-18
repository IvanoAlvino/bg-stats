import { database } from "./db";
import { storedGoals, type GoalState } from "@/domain/goals";

export async function savedGoals(): Promise<GoalState> {
  const { revision, definitions } =
    await database().goalState.findUniqueOrThrow({ where: { id: 1 } });
  return { revision, definitions: storedGoals.parse(definitions) };
}
