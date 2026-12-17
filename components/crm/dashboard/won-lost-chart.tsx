"use client";

import { useTranslations } from "next-intl";
import { Bar, BarChart, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { monthBars } from "@/lib/crm/dashboard";
import { formatCurrency, formatNumber } from "@/lib/crm/format";

type Month = ReturnType<typeof monthBars>[number];

// Enrolled in the app's one accent, withdrawn a neutral grey: told apart in every color vision,
// each 3:1 or more on white (the dataviz validator).
const ENROLLED = "#0058cc";
const WITHDRAWN = "#8e959e";

/** Closed applications of the last six months, enrolled beside withdrawn. */
export function WonLostChart({ data, currency }: { data: Month[]; currency: string }) {
  const t = useTranslations("dashboard.wonLost");
  if (data.every((d) => d.won === 0 && d.lost === 0))
    return (
      <p className="text-muted-foreground flex h-56 items-center justify-center text-sm">
        {t("empty")}
      </p>
    );
  const line = (label: string, count: number, value: number) =>
    `${label} ${formatNumber(count)}${value > 0 ? ` · ${formatCurrency(value, currency)}` : ""}`;

  return (
    <>
      {/* Seen, not read: the table below is the same figures for a screen reader. */}
      <div className="h-56 w-full min-w-0" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -20 }} barGap={2}>
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 12, fill: "#4b5563" }}
            />
            <YAxis
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 12, fill: "#6b7280" }}
              width={40}
            />
            <Tooltip
              cursor={{ fill: "rgba(17,24,39,0.04)" }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const d = payload[0].payload as Month;
                return (
                  <div className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs text-gray-700 shadow-md">
                    <p className="font-medium text-gray-900">{d.label}</p>
                    <p>{line(t("won"), d.won, d.wonValue)}</p>
                    <p>{line(t("lost"), d.lost, d.lostValue)}</p>
                  </div>
                );
              }}
            />
            <Legend
              verticalAlign="top"
              align="right"
              height={24}
              iconType="circle"
              iconSize={8}
              formatter={(value) => <span className="text-xs text-gray-600">{value}</span>}
            />
            <Bar
              dataKey="won"
              name={t("won")}
              fill={ENROLLED}
              radius={[4, 4, 0, 0]}
              maxBarSize={20}
              isAnimationActive={false}
            />
            <Bar
              dataKey="lost"
              name={t("lost")}
              fill={WITHDRAWN}
              radius={[4, 4, 0, 0]}
              maxBarSize={20}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <thead>
          <tr>
            <th scope="col">{t("month")}</th>
            <th scope="col">{t("won")}</th>
            <th scope="col">{t("lost")}</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.key}>
              <th scope="row">{d.label}</th>
              <td>{formatNumber(d.won)}</td>
              <td>{formatNumber(d.lost)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
