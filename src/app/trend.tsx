"use client";
import { init, use, graphic } from "echarts/core";
import { LineChart } from "echarts/charts";
import { GridComponent, TooltipComponent } from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
import { useEffect, useRef } from "react";

use([LineChart, GridComponent, TooltipComponent, SVGRenderer]);

export default function Trend({
  labels,
  points,
  unit,
  light,
  pick,
}: {
  labels: string[];
  points: (number | null)[];
  unit: string;
  light: boolean;
  pick: (index: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const chart = init(el, null, { renderer: "svg" });
    const color = light ? "#5943de" : "#9281ff";
    const label = {
      color: light ? "#475569" : "#9aa5bb",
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
          lineStyle: { type: "dashed", color: light ? "#dee3ef" : "#30384d" },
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
            borderColor: light ? "white" : "#171e30",
          },
          lineStyle: { color, width: 3 },
          areaStyle: {
            color: new graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: "#8066ff99" },
              { offset: 1, color: "#8066ff01" },
            ]),
          },
          data: points,
        },
      ],
    });
    chart.on("click", "series.line", ({ dataIndex }) => pick(dataIndex));
    const watcher = new ResizeObserver(() => chart.resize());
    watcher.observe(el);
    return () => {
      watcher.disconnect();
      chart.dispose();
    };
  }, [labels, points, unit, light, pick]);
  return (
    <>
      <div className="trend" aria-hidden ref={ref} />
      <table className="sr-only">
        <caption>{unit} over time</caption>
        <tbody>
          {labels.map((v, i) => (
            <tr key={v}>
              <th>{v}</th>
              <td>{points[i] ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
