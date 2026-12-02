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

interface AdminOverviewChartsProps {
  studentsBySportChart: Array<{ name: string; students: number }>;
  teamStatusChart: Array<{ name: string; value: number; color: string }>;
  completionPct: number;
  fullTeams: number;
  incompleteTeams: number;
  closedTeams: number;
}

export default function AdminOverviewCharts({
  studentsBySportChart,
  teamStatusChart,
  completionPct,
  fullTeams,
  incompleteTeams,
  closedTeams,
}: AdminOverviewChartsProps) {
  return (
    <div className="grid lg:grid-cols-12 gap-6">
      {/* Students by Sport BarChart */}
      <div className="lg:col-span-8 rounded-2xl">
        <div className="card h-full">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-forest font-display text-lg uppercase">Students by Sport</h2>
              <p className="text-charcoal-muted text-xs">Distribution across configured categories</p>
            </div>
            <Link to="/admin/sports" className="text-xs text-forest font-semibold hover:underline">
              Manage Sports →
            </Link>
          </div>
          <div className="h-72 w-full">
            {studentsBySportChart.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={studentsBySportChart} margin={{ top: 10, right: 10, left: -16, bottom: 20 }}>
                  <XAxis
                    dataKey="name"
                    stroke="#4A5D52"
                    fontSize={11}
                    tickLine={false}
                    interval={0}
                    angle={-25}
                    textAnchor="end"
                  />
                  <YAxis stroke="#4A5D52" fontSize={11} tickLine={false} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FAF4E6',
                      border: '1px solid #C69A45',
                      borderRadius: '10px',
                      color: '#26352D',
                    }}
                  />
                  <Bar dataKey="students" fill="#173F32" radius={[6, 6, 0, 0]} />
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

      {/* Team Completion Donut */}
      <div className="lg:col-span-4 rounded-2xl">
        <div className="card h-full flex flex-col justify-between">
          <div>
            <h2 className="text-forest font-display text-lg uppercase">Team Completion</h2>
            <p className="text-charcoal-muted text-xs">Full QR-ready teams vs incomplete squads</p>
          </div>
          <div className="h-56 w-full flex items-center justify-center relative">
            {teamStatusChart.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={teamStatusChart}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={82}
                    paddingAngle={4}
                  >
                    {teamStatusChart.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FAF4E6',
                      border: '1px solid #C69A45',
                      borderRadius: '10px',
                      color: '#26352D',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="text-charcoal-muted text-sm">No teams created yet</div>
            )}
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <div className="font-display text-3xl font-bold text-forest">{completionPct}%</div>
              <div className="text-[10px] text-charcoal-muted uppercase tracking-wider">Full</div>
            </div>
          </div>
          <div className="space-y-1.5 text-xs pt-2 border-t border-stone">
            <div className="flex justify-between">
              <span className="text-success font-medium">● Full (QR Eligible)</span>
              <span className="text-charcoal font-semibold">{fullTeams}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-forest font-medium">● Incomplete</span>
              <span className="text-charcoal font-semibold">{incompleteTeams}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gold-ink font-medium">● Closed</span>
              <span className="text-charcoal font-semibold">{closedTeams}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
