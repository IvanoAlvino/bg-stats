"use client";
import { init, use, graphic } from "echarts/core";
import { LineChart } from "echarts/charts";
import { GridComponent, TooltipComponent } from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
import { useEffect, useRef } from "react";
import { ChartTable } from "./ui/chart-table";

use([LineChart, GridComponent, TooltipComponent, SVGRenderer]);

export default function Trend({
  labels,
  points,
  unit,
  name,
  compare,
  theme,
  pick,
}: {
  labels: string[];
  points: (number | null)[];
  unit: string;
  /** Name of the current period, shown in the tooltip when comparing. */
  name?: string;
  /** The compared period, drawn as a dashed amber line. */
  compare?: { name: string; labels: string[]; points: (number | null)[] };
  /** The app theme. The chart reads its colors again when this changes. */
  theme: string;
  pick: (index: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // The chart is made again only when its data changes, not on each render
  // of the parent, so an open tooltip stays.
  const latest = useRef(pick);
  latest.current = pick;
  const signature = JSON.stringify([
    labels,
    points,
    unit,
    name,
    compare,
    theme,
  ]);
  useEffect(() => {
    const el = ref.current!;
    const chart = init(el, null, { renderer: "svg" });
    const css = getComputedStyle(el);
    const token = (name: string, fallback: string) =>
      css.getPropertyValue(name).trim() || fallback;
    const color = token("--accent", "#9281ff");
    const amber = token("--period-then", "#f0b350");
    // The area gradient needs a six-digit hex color to add the alpha to.
    const brand = token("--brand", "");
    const fill = /^#[0-9a-f]{6}$/i.test(brand) ? brand : "#8066ff";
    const label = {
      color: token("--muted", "#9aa5bb"),
      fontSize: 12,
      fontFamily: "inherit",
      margin: 14,
    };
    chart.setOption({
      animation: false,
      grid: { left: 34, top: 15, bottom: 32, right: 16 },
      tooltip: {
        trigger: "axis",
        renderMode: "richText",
        backgroundColor: "#20283d",
        borderWidth: 0,
        textStyle: { color: "#fff" },
        ...(compare && {
          formatter: (params: unknown) =>
            (
              params as {
                seriesIndex: number;
                dataIndex: number;
                value: number | null;
              }[]
            )
              .map(
                (p) =>
                  (p.seriesIndex
                    ? compare.name +
                      " · " +
                      (compare.labels[p.dataIndex] || "—")
                    : name + " · " + labels[p.dataIndex]) +
                  ": " +
                  (p.value ?? "—"),
              )
              .join("\n"),
        }),
      },
      xAxis: {
        type: "category",
        data: labels,
        boundaryGap: false,
        axisLabel: label,
        axisTick: { show: false },
        axisLine: { show: false },
      },
      yAxis: {
        type: "value",
        minInterval: unit === "Hours" ? 0.01 : 1,
        axisLabel: label,
        splitLine: {
          lineStyle: { type: "dashed", color: token("--border", "#30384d") },
        },
      },
      series: [
        {
          name: unit,
          type: "line",
          smooth: 0.3,
          smoothMonotone: "x",
          symbol: "circle",
          symbolSize: 7,
          itemStyle: {
            color,
            borderWidth: 1.6,
            borderColor: token("--surface", "#171e30"),
          },
          lineStyle: { color, width: 3 },
          areaStyle: {
            color: new graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: fill + "99" },
              { offset: 1, color: fill + "01" },
            ]),
          },
          data: points,
        },
        ...(compare
          ? [
              {
                name: compare.name,
                type: "line",
                smooth: 0.3,
                smoothMonotone: "x",
                symbol: "circle",
                symbolSize: 5,
                itemStyle: { color: amber },
                lineStyle: { color: amber, width: 2, type: "dashed" },
                data: compare.points,
                z: 1,
              },
            ]
          : []),
      ],
    });
    chart.on("click", "series.line", ({ seriesIndex, dataIndex }) => {
      if (!seriesIndex) latest.current(dataIndex);
    });
    const watcher = new ResizeObserver(() => chart.resize());
    watcher.observe(el);
    return () => {
      watcher.disconnect();
      chart.dispose();
    };
    // The signature holds all the values that the chart reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);
  return (
    <>
      <div className="trend" aria-hidden ref={ref} />
      <ChartTable
        caption={unit + " over time"}
        pick={pick}
        rows={labels.map((v, i) => ({
          label: v,
          values: compare ? [points[i], compare.points[i]] : [points[i]],
        }))}
      />
    </>
  );
}
