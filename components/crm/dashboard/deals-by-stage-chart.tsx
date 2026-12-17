"use client";

import { useTranslations } from "next-intl";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { stageBars } from "@/lib/crm/dashboard";
import { formatCompactCurrency, formatCurrency, formatNumber } from "@/lib/crm/format";

type Stage = ReturnType<typeof stageBars>[number];

/** Open applications per stage of the default funnel, one series sized by est. net tuition. */
export function DealsByStageChart({ data, currency }: { data: Stage[]; currency: string }) {
  const t = useTranslations("dashboard.byStage");
  if (data.every((d) => d.count === 0))
    return (
      <p className="text-muted-foreground flex h-56 items-center justify-center text-sm">
        {t("empty")}
      </p>
    );
  const detail = (d: Stage) =>
    `${t("count", { count: d.count })}${d.value > 0 ? ` · ${formatCurrency(d.value, currency)}` : ""}`;

  return (
    <>
      {/* Seen, not read: the table below is the same figures for a screen reader. */}
      <div className="h-56 w-full min-w-0" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            layout="vertical"
            margin={{ top: 4, right: 64, bottom: 4, left: 4 }}
          >
            <XAxis type="number" hide />
            <YAxis
              type="category"
              dataKey="name"
              width={110}
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 12, fill: "#4b5563" }}
            />
            <Tooltip
              cursor={{ fill: "rgba(17,24,39,0.04)" }}
              content={({ active, payload }) =>
                active && payload?.length ? (
                  <div className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs shadow-md">
                    <p className="font-medium text-gray-900">
                      {(payload[0].payload as Stage).name}
                    </p>
                    <p className="text-gray-700">{detail(payload[0].payload as Stage)}</p>
                  </div>
                ) : null
              }
            />
            <Bar
              dataKey="value"
              fill="#0058cc"
              radius={[0, 4, 4, 0]}
              barSize={16}
              isAnimationActive={false}
              label={{
                position: "right",
                fontSize: 12,
                fill: "#4b5563",
                formatter: (v: number) => formatCompactCurrency(Number(v), currency),
              }}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <thead>
          <tr>
            <th scope="col">{t("stage")}</th>
            <th scope="col">{t("applications")}</th>
            <th scope="col">{t("value")}</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d, i) => (
            <tr key={i}>
              <th scope="row">{d.name}</th>
              <td>{formatNumber(d.count)}</td>
              <td>{formatCurrency(d.value, currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
