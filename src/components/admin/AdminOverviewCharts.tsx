import { Link } from 'react-router-dom';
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
} from 'recharts';
import { useTheme } from '../../lib/theme';

interface AdminOverviewChartsProps {
  studentsBySportChart: Array<{ name: string; students: number }>;
  mealDistributionChart: Array<{ name: string; value: number; color: string }>;
  qrCompletionPct: number;
  vegCount: number;
  nonVegCount: number;
  pendingCount: number;
}

export default function AdminOverviewCharts({
  studentsBySportChart,
  mealDistributionChart,
  qrCompletionPct,
  vegCount,
  nonVegCount,
  pendingCount,
}: AdminOverviewChartsProps) {
  const { isDark } = useTheme();
  const axisColor = isDark ? '#A8B2C1' : '#64748B';
  const tooltipStyle = {
    backgroundColor: isDark ? '#1C2633' : '#FFFFFF',
    border: isDark ? '1px solid #293445' : '1px solid #F1DCCB',
    borderRadius: '12px',
    color: isDark ? '#FFF4E8' : '#1F1F1F',
    boxShadow: isDark ? '0 8px 24px rgba(0,0,0,0.35)' : '0 6px 20px rgba(31,31,31,0.12)',
  };

  return (
    <div className="grid lg:grid-cols-12 gap-6">
      {/* Students by Sport BarChart */}
      <div className="lg:col-span-8 rounded-2xl">
        <div className="card h-full">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-brand-ink font-display text-lg uppercase">Participants by Sport</h2>
              <p className="text-charcoal-muted text-xs">Individual registrations across active sports</p>
            </div>
            <Link to="/admin/sports" className="text-xs text-brand-ink font-semibold hover:underline">
              Manage Sports →
            </Link>
          </div>
          <div className="h-72 w-full">
            {studentsBySportChart.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={studentsBySportChart} margin={{ top: 10, right: 10, left: -16, bottom: 20 }}>
                  <XAxis
                    dataKey="name"
                    stroke={axisColor}
                    fontSize={11}
                    tickLine={false}
                    interval={0}
                    angle={-25}
                    textAnchor="end"
                  />
                  <YAxis stroke={axisColor} fontSize={11} tickLine={false} allowDecimals={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="students" fill="#FF6A00" radius={[6, 6, 0, 0]} />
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
          <div>
            <h2 className="text-brand-ink font-display text-lg uppercase">Meal &amp; QR E-Pass Split</h2>
            <p className="text-charcoal-muted text-xs">Veg vs Non-Veg meal orders &amp; pending E-Passes</p>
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
              <div className="font-display text-3xl font-bold text-charcoal">{qrCompletionPct}%</div>
              <div className="text-[10px] text-charcoal-muted uppercase tracking-wider">QR Ready</div>
            </div>
          </div>
          <div className="space-y-1.5 text-xs pt-2 border-t border-stone">
            <div className="flex justify-between">
              <span className="text-success font-medium">● Veg Meal (QR Active)</span>
              <span className="text-charcoal font-semibold">{vegCount}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-brand-ink font-medium">● Non-Veg Meal (QR Active)</span>
              <span className="text-charcoal font-semibold">{nonVegCount}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#D97706] dark:text-[#FFC107] font-medium">● Order Pending</span>
              <span className="text-charcoal font-semibold">{pendingCount}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
