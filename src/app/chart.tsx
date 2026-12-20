"use client";
import { init, use } from "echarts/core";
import { BarChart, PieChart } from "echarts/charts";
import { GridComponent, TooltipComponent } from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
import { useEffect, useRef } from "react";

use([BarChart, PieChart, GridComponent, TooltipComponent, SVGRenderer]);

// One chart in an element. The chart draws again when the data or the theme
// changes, and follows the size of the element.
function useChart(
  build: (
    token: (name: string, fallback: string) => string,
  ) => Record<string, unknown>,
  pick: (index: number) => void,
  signature: string,
) {
  const ref = useRef<HTMLDivElement>(null);
  const latest = useRef({ build, pick });
  latest.current = { build, pick };
  useEffect(() => {
    const el = ref.current!;
    const chart = init(el, null, { renderer: "svg" });
    const css = getComputedStyle(el);
    chart.setOption(
      latest.current.build(
        (name, fallback) => css.getPropertyValue(name).trim() || fallback,
      ),
    );
    chart.on("click", ({ dataIndex }) => latest.current.pick(dataIndex));
    const watcher = new ResizeObserver(() => chart.resize());
    watcher.observe(el);
    return () => {
      watcher.disconnect();
      chart.dispose();
    };
  }, [signature]);
  return ref;
}
const tooltip = {
  renderMode: "richText",
  backgroundColor: "#20283d",
  borderWidth: 0,
  textStyle: { color: "#fff" },
};

export type Bar = {
  label: string;
  /** Full name, for the tooltip. */
  title: string;
  value: number;
  /** The value in words, e.g. "3 plays". */
  text: string;
};
export function Bars({
  name,
  bars,
  theme,
  pick,
}: {
  name: string;
  bars: Bar[];
  /** The app theme. The chart reads its colors again when this changes. */
  theme: string;
  pick: (index: number) => void;
}) {
  const ref = useChart(
    (token) => {
      const label = {
        color: token("--muted", "#9aa5bb"),
        fontSize: 12,
        fontFamily: "inherit",
      };
      return {
        animation: false,
        grid: { left: 40, top: 15, bottom: 30, right: 12 },
        tooltip: {
          ...tooltip,
          trigger: "axis",
          axisPointer: { type: "shadow" },
          formatter: (params: unknown) => {
            const bar = bars[(params as { dataIndex: number }[])[0].dataIndex];
            return bar.title + ": " + bar.text;
          },
        },
        xAxis: {
          type: "category",
          data: bars.map((b) => b.label),
          axisLabel: { ...label, margin: 12, hideOverlap: true },
          axisTick: { show: false },
          axisLine: { lineStyle: { color: token("--border", "#30384d") } },
        },
        yAxis: {
          type: "value",
          minInterval: bars.every((b) => Number.isInteger(b.value)) ? 1 : 0.01,
          axisLabel: label,
          splitLine: {
            lineStyle: { type: "dashed", color: token("--border", "#30384d") },
          },
        },
        series: [
          {
            type: "bar",
            data: bars.map((b) => b.value),
            barMaxWidth: 34,
            barCategoryGap: "22%",
            cursor: "pointer",
            itemStyle: {
              color: token("--accent", "#9281ff"),
              borderRadius: [4, 4, 0, 0],
            },
          },
        ],
      };
    },
    pick,
    JSON.stringify([bars, theme]),
  );
  return (
    <>
      <div className="trend" aria-hidden ref={ref} />
      {/* The box hides the table. A table does not obey the 1px width itself. */}
      <div className="sr-only">
        <table>
          <caption>{name}</caption>
          <tbody>
            {bars.map((b) => (
              <tr key={b.title}>
                <th>{b.title}</th>
                <td>{b.text}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export type Slice = { label: string; value: number; color: string };
/** A pie only. The legend with the names and the values is in the page. */
export function Pie({
  name,
  slices,
  theme,
  pick,
}: {
  name: string;
  slices: Slice[];
  theme: string;
  pick: (index: number) => void;
}) {
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  const ref = useChart(
    (token) => ({
      animation: false,
      tooltip: {
        ...tooltip,
        trigger: "item",
        formatter: (params: unknown) => {
          const s = slices[(params as { dataIndex: number }).dataIndex];
          return (
            s.label +
            ": " +
            s.value +
            " (" +
            Math.round((s.value / total) * 100) +
            "%)"
          );
        },
      },
      series: [
        {
          type: "pie",
          radius: "92%",
          // The first slice starts at 12 o'clock and the slices go clockwise.
          startAngle: 90,
          label: { show: false },
          cursor: "pointer",
          emphasis: { scaleSize: 4 },
          // A gap in the color of the surface divides two slices.
          itemStyle: {
            borderColor: token("--surface", "#171e30"),
            borderWidth: slices.length > 1 ? 2 : 0,
          },
          data: slices.map((s) => ({
            name: s.label,
            value: s.value,
            itemStyle: { color: s.color },
          })),
        },
      ],
    }),
    pick,
    JSON.stringify([slices, theme]),
  );
  return <div className="pie" role="img" aria-label={name} ref={ref} />;
}
