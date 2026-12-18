import type { TitleList } from "@/domain/collection";
import { useExplorer } from "../explorer/shared";
export const clear = {
  query: "",
  collectionSort: undefined,
  copyGroup: undefined,
  moneyGroup: undefined,
  acquisitionPeriod: undefined,
  titleList: undefined,
};
export function useCollectionNavigation() {
  const { update } = useExplorer();
  return {
    titles: (titleList: TitleList) =>
      update({ ...clear, section: "Utilization", titleList }),
    copies: (
      copyGroup?: string,
      moneyGroup?: string,
      acquisitionPeriod?: string,
    ) =>
      update({
        ...clear,
        section: "Copies & costs",
        copyGroup,
        moneyGroup,
        acquisitionPeriod,
      }),
  };
}
