import { Link } from 'react-router-dom';
import { ChartBar, ForkKnife, QrCode, Trophy } from '@phosphor-icons/react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
} from 'recharts';
import { useTheme } from '../../lib/theme';

interface AdminOverviewChartsProps {
  studentsBySportChart: Array<{ name: string; fullName?: string; students: number }>;
  mealDistributionChart: Array<{ name: string; value: number; color: string }>;
  qrCompletionPct: number;
  vegCount: number;
  nonVegCount: number;
  pendingCount: number;
  totalParticipants?: number;
  qualifyingTeams?: number;
}

export default function AdminOverviewCharts({
  studentsBySportChart,
  mealDistributionChart,
  qrCompletionPct,
  vegCount,
  nonVegCount,
  pendingCount,
  totalParticipants = 0,
  qualifyingTeams = 0,
}: AdminOverviewChartsProps) {
  const { isDark } = useTheme();
  const axisColor = isDark ? '#A8B2C1' : '#64748B';
  const gridColor = isDark ? 'rgba(168, 178, 193, 0.10)' : 'rgba(100, 116, 139, 0.14)';
  const tooltipStyle = {
    backgroundColor: isDark ? '#1C2633' : '#FFFFFF',
    border: isDark ? '1px solid #293445' : '1px solid #F1DCCB',
    borderRadius: '12px',
    color: isDark ? '#FFF4E8' : '#1F1F1F',
    boxShadow: isDark ? '0 8px 24px rgba(0,0,0,0.35)' : '0 6px 20px rgba(31,31,31,0.12)',
  };

  return (
    <div className="grid lg:grid-cols-12 gap-6">
      {/* Participants by Sport BarChart */}
      <div className="lg:col-span-8 rounded-2xl">
        <div className="card h-full flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="icon-box w-10 h-10 bg-brand-highlight border-brand/25 text-brand">
                <ChartBar weight="duotone" className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-brand-ink font-display text-lg uppercase leading-tight">
                  Participants by Sport
                </h2>
                <p className="text-charcoal-muted text-xs">
                  {totalParticipants} active registration(s) · {qualifyingTeams} qualifying team(s)
                </p>
              </div>
            </div>
            <Link
              to="/admin/sports"
              className="text-xs text-brand-ink font-semibold hover:underline inline-flex items-center gap-1"
            >
              <Trophy weight="duotone" className="w-3.5 h-3.5" /> Manage Sports →
            </Link>
          </div>
          <div className="h-72 w-full">
            {studentsBySportChart.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={studentsBySportChart} margin={{ top: 10, right: 10, left: -16, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis
                    dataKey="name"
                    stroke={axisColor}
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    interval={0}
                    angle={-22}
                    textAnchor="end"
                  />
                  <YAxis
                    stroke={axisColor}
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(value) => [value, 'Participants']}
                    labelFormatter={(_label, payload) =>
                      (payload?.[0]?.payload as { fullName?: string; name?: string })?.fullName ||
                      String(_label)
                    }
                  />
                  <Bar
                    name="Participants"
                    dataKey="students"
                    fill="#FF6A00"
                    radius={[8, 8, 2, 2]}
                    maxBarSize={54}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-charcoal-muted text-sm">
                No sport data available yet
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Meal & Virtual E-Pass Distribution Donut */}
      <div className="lg:col-span-4 rounded-2xl">
        <div className="card h-full flex flex-col justify-between">
          <div className="flex items-center gap-3">
            <div className="icon-box w-10 h-10 bg-brand-highlight border-brand/25 text-brand">
              <QrCode weight="duotone" className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-brand-ink font-display text-lg uppercase leading-tight">
                Meal &amp; QR E-Pass Split
              </h2>
              <p className="text-charcoal-muted text-xs">
                Veg vs Non-Veg orders &amp; pending E-Passes
              </p>
            </div>
          </div>

          <div className="h-56 w-full flex items-center justify-center relative">
            {mealDistributionChart.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={mealDistributionChart}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={82}
                    paddingAngle={4}
                  >
                    {mealDistributionChart.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="text-charcoal-muted text-sm">No participants registered yet</div>
            )}
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <div className="font-display text-3xl font-bold text-charcoal tabular-nums">
                {qrCompletionPct}%
              </div>
              <div className="text-[10px] text-charcoal-muted uppercase tracking-wider font-semibold">
                QR Ready
              </div>
            </div>
          </div>

          <div className="space-y-2 text-xs pt-3 border-t border-stone">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-success font-medium">
                <span className="w-2.5 h-2.5 rounded-full bg-[#22C55E]" aria-hidden="true" />
                <ForkKnife weight="duotone" className="w-3.5 h-3.5" />
                Veg Meal (QR Active)
              </span>
              <span className="text-charcoal font-semibold tabular-nums">{vegCount}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-brand-ink font-medium">
                <span className="w-2.5 h-2.5 rounded-full bg-[#FF6A00]" aria-hidden="true" />
                <ForkKnife weight="duotone" className="w-3.5 h-3.5" />
                Non-Veg Meal (QR Active)
              </span>
              <span className="text-charcoal font-semibold tabular-nums">{nonVegCount}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-[#D97706] dark:text-[#FFC107] font-medium">
                <span className="w-2.5 h-2.5 rounded-full bg-[#FFC107]" aria-hidden="true" />
                Order Pending
              </span>
              <span className="text-charcoal font-semibold tabular-nums">{pendingCount}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
