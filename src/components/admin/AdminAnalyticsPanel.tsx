import React from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { DailyAnalytics, Expense, PublicProduct, Sale } from '../../lib/types';
import { formatINR } from '../../lib/utils';

interface ChartsProps {
  analytics: DailyAnalytics[];
  sales: Sale[];
  expenses: Expense[];
  products: PublicProduct[];
}

const CHART_COLORS = ['#722F37', '#C6A75E', '#1D6F42', '#48607D', '#A55143', '#755B98'];

export const AdminCharts: React.FC<ChartsProps> = ({ analytics, sales, expenses, products }) => {
  const trafficData = analytics.slice(-14).map((d) => ({
    date: d.dateKey.slice(5),
    visitors: d.visitors || 0,
    returning: d.returningVisitors || 0,
    whatsapp: d.whatsappClicks || 0,
  }));

  // Group sales & expenses by dateKey (real data only!)
  const dateMap = new Map<string, { date: string; revenue: number; profit: number; expenses: number }>();
  sales
    .filter((s) => s.status === 'completed')
    .forEach((s) => {
      const cur = dateMap.get(s.dateKey) || { date: s.dateKey.slice(5), revenue: 0, profit: 0, expenses: 0 };
      cur.revenue += s.revenue;
      cur.profit += s.grossProfit;
      dateMap.set(s.dateKey, cur);
    });
  expenses.forEach((e) => {
    const cur = dateMap.get(e.dateKey) || { date: e.dateKey.slice(5), revenue: 0, profit: 0, expenses: 0 };
    cur.expenses += e.amount;
    dateMap.set(e.dateKey, cur);
  });
  const financeData = Array.from(dateMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-14)
    .map(([, v]) => v);

  // Category distribution from real inventory
  const catCounts = new Map<string, number>();
  products.forEach((p) => {
    const k = p.categoryName || p.categoryGroup;
    catCounts.set(k, (catCounts.get(k) || 0) + (p.availableQty || 0));
  });
  const categoryData = Array.from(catCounts.entries())
    .map(([name, value]) => ({ name, value }))
    .filter((x) => x.value > 0)
    .slice(0, 6);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Daily Website Traffic */}
      <div className="bg-white border border-[#242424]/10 rounded-xl p-5">
        <h3 className="font-serif text-lg text-[#242424] mb-1">Daily Website Traffic</h3>
        <p className="text-xs text-[#242424]/55 mb-4">Real anonymous visitor & WhatsApp click trends</p>
        {trafficData.length === 0 ? (
          <div className="h-56 flex items-center justify-center text-xs text-[#242424]/50">
            Visitor analytics will appear here as shoppers browse your catalogue.
          </div>
        ) : (
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trafficData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EFEAE0" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#666' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#666' }} />
                <Tooltip />
                <Area type="monotone" dataKey="visitors" stroke="#722F37" fill="#722F37" fillOpacity={0.14} name="Visitors" />
                <Area type="monotone" dataKey="whatsapp" stroke="#1D6F42" fill="#1D6F42" fillOpacity={0.12} name="WhatsApp Clicks" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Revenue, Profit & Expenses */}
      <div className="bg-white border border-[#242424]/10 rounded-xl p-5">
        <h3 className="font-serif text-lg text-[#242424] mb-1">Revenue, Profit & Expenses</h3>
        <p className="text-xs text-[#242424]/55 mb-4">Recorded sales and expenses in INR</p>
        {financeData.length === 0 ? (
          <div className="h-56 flex items-center justify-center text-xs text-[#242424]/50">
            Record your first sale or expense to view financial performance.
          </div>
        ) : (
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={financeData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EFEAE0" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#666' }} />
                <YAxis tick={{ fontSize: 11, fill: '#666' }} />
                <Tooltip formatter={(val) => formatINR(Number(val ?? 0))} />
                <Bar dataKey="revenue" fill="#722F37" radius={[4, 4, 0, 0]} name="Revenue" />
                <Bar dataKey="profit" fill="#C6A75E" radius={[4, 4, 0, 0]} name="Gross Profit" />
                <Bar dataKey="expenses" fill="#48607D" radius={[4, 4, 0, 0]} name="Expenses" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Stock by Category */}
      <div className="bg-white border border-[#242424]/10 rounded-xl p-5 lg:col-span-2">
        <h3 className="font-serif text-lg text-[#242424] mb-1">Available Stock by Category</h3>
        <p className="text-xs text-[#242424]/55 mb-4">Live unit distribution across active collections</p>
        {categoryData.length === 0 ? (
          <div className="h-52 flex items-center justify-center text-xs text-[#242424]/50">
            Add products to view category distribution.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={categoryData} dataKey="value" nameKey="name" innerRadius={48} outerRadius={80} paddingAngle={2}>
                    {categoryData.map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-2.5">
              {categoryData.map((entry, idx) => (
                <div key={entry.name} className="flex items-center justify-between text-sm py-1.5 border-b border-[#242424]/6 last:border-0">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-3 h-3 rounded-sm shrink-0"
                      style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                    />
                    <span className="text-[#242424]/85">{entry.name}</span>
                  </div>
                  <span className="font-medium tabular-nums text-[#242424]">{entry.value} pcs</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
