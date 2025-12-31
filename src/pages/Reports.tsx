
import React, { useState, useMemo } from 'react';
import { useStore } from '../context/StoreContext';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line, PieChart, Pie, Cell 
} from 'recharts';
import { 
  TrendingUp, DollarSign, ShoppingBag, Layers, Package
} from 'lucide-react';
import { Financial } from '../utils/math';

type ReportType = 'sales' | 'profit' | 'cashbook' | 'stock' | 'items';
type DateRange = 'today' | 'week' | 'month' | 'year' | 'all';

export const Reports = () => {
  const { state } = useStore();
  const [activeTab, setActiveTab] = useState<ReportType>('sales');
  const [dateRange, setDateRange] = useState<DateRange>('month');

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  const formatMoney = (amount: any) => `PKR ${Number(amount).toLocaleString()}`;

  // Date Filtering Logic
  const filterDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    
    switch (dateRange) {
      case 'today':
        return date >= today;
      case 'week':
        const lastWeek = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
        return date >= lastWeek;
      case 'month':
        const lastMonth = new Date(today.getFullYear(), today.getMonth(), 1);
        return date >= lastMonth;
      case 'year':
        const thisYear = new Date(today.getFullYear(), 0, 1);
        return date >= thisYear;
      case 'all':
        return true;
      default:
        return true;
    }
  };

  // --- SALES REPORT DATA ---
  const salesData = useMemo(() => {
    const filteredOrders = state.orders.filter(o => filterDate(o.date) && o.status !== 'refunded');
    // Use Financial Engine for summing
    const totalRevenue = filteredOrders.reduce((acc, o) => Financial.add(acc, o.total), 0);
    const totalOrders = filteredOrders.length;
    const avgOrderValue = totalOrders > 0 ? Financial.div(totalRevenue, totalOrders) : 0;

    // Chart Data
    const chartMap: Record<string, number> = {};
    filteredOrders.forEach(o => {
      const key = formatDate(o.date);
      chartMap[key] = Financial.add(chartMap[key] || 0, o.total);
    });
    
    const chartData = Object.entries(chartMap).map(([name, value]) => ({ name, value }));

    return { totalRevenue, totalOrders, avgOrderValue, chartData, filteredOrders };
  }, [state.orders, dateRange]);

  // --- PROFIT REPORT DATA ---
  const profitData = useMemo(() => {
    const filteredOrders = state.orders.filter(o => filterDate(o.date) && o.status !== 'refunded');
    
    let grossRevenue = 0;
    let costOfGoods = 0;

    filteredOrders.forEach(order => {
      grossRevenue = Financial.add(grossRevenue, order.total);
      order.items.forEach(item => {
        costOfGoods = Financial.add(costOfGoods, Financial.lineTotal(item.costPrice, item.qty));
      });
    });

    const netProfit = Financial.sub(grossRevenue, costOfGoods);
    const margin = grossRevenue > 0 ? (netProfit / grossRevenue) * 100 : 0;

    // Chart Data (Profit per day)
    const chartMap: Record<string, number> = {};
    filteredOrders.forEach(o => {
      const key = formatDate(o.date);
      let orderCost = 0;
      o.items.forEach(i => orderCost = Financial.add(orderCost, Financial.lineTotal(i.costPrice, i.qty)));
      const orderProfit = Financial.sub(o.total, orderCost);
      chartMap[key] = Financial.add(chartMap[key] || 0, orderProfit);
    });
    const chartData = Object.entries(chartMap).map(([name, value]) => ({ name, value }));

    return { grossRevenue, costOfGoods, netProfit, margin, chartData };
  }, [state.orders, dateRange]);

  // --- CASHBOOK REPORT DATA ---
  const cashbookData = useMemo(() => {
    const filteredEntries = state.ledger.filter(e => filterDate(e.date) && e.status === 'cleared');
    
    const cashIn = filteredEntries.filter(e => e.type === 'credit').reduce((acc, e) => Financial.add(acc, e.amount), 0);
    const cashOut = filteredEntries.filter(e => e.type === 'debit').reduce((acc, e) => Financial.add(acc, e.amount), 0);
    const netFlow = Financial.sub(cashIn, cashOut);

    const byAccount = {
      cash: filteredEntries.filter(e => e.account === 'cash').reduce((acc, e) => Financial.add(acc, (e.type === 'credit' ? e.amount : -e.amount)), 0),
      jazzcash: filteredEntries.filter(e => e.account === 'jazzcash').reduce((acc, e) => Financial.add(acc, (e.type === 'credit' ? e.amount : -e.amount)), 0),
      bank: filteredEntries.filter(e => e.account === 'bank').reduce((acc, e) => Financial.add(acc, (e.type === 'credit' ? e.amount : -e.amount)), 0),
    };

    return { cashIn, cashOut, netFlow, byAccount, filteredEntries };
  }, [state.ledger, dateRange]);

  // --- STOCK REPORT DATA ---
  const stockData = useMemo(() => {
    const totalValuation = state.products.reduce((acc, p) => Financial.add(acc, Financial.lineTotal(p.costPrice, p.stock)), 0);
    const totalRetailValue = state.products.reduce((acc, p) => Financial.add(acc, Financial.lineTotal(p.price, p.stock)), 0);
    const potentialProfit = Financial.sub(totalRetailValue, totalValuation);

    // Category Breakdown
    const byCategory: Record<string, number> = {};
    state.products.forEach(p => {
      const val = Financial.lineTotal(p.costPrice, p.stock);
      byCategory[p.category] = Financial.add(byCategory[p.category] || 0, val);
    });
    const pieData = Object.entries(byCategory).map(([name, value]) => ({ name, value }));

    return { totalValuation, totalRetailValue, potentialProfit, pieData };
  }, [state.products]);

  // --- ITEM REPORT DATA ---
  const itemData = useMemo(() => {
    const filteredOrders = state.orders.filter(o => filterDate(o.date) && o.status !== 'refunded');
    const productStats: Record<string, { name: string, qty: number, revenue: number, profit: number }> = {};

    filteredOrders.forEach(order => {
      order.items.forEach(item => {
        if (!productStats[item.id]) {
          productStats[item.id] = { name: item.name, qty: 0, revenue: 0, profit: 0 };
        }
        productStats[item.id].qty += item.qty;
        productStats[item.id].revenue = Financial.add(productStats[item.id].revenue, Financial.lineTotal(item.price, item.qty));
        const itemProfit = Financial.sub(Financial.lineTotal(item.price, item.qty), Financial.lineTotal(item.costPrice, item.qty));
        productStats[item.id].profit = Financial.add(productStats[item.id].profit, itemProfit);
      });
    });

    const items = Object.values(productStats);
    const topSelling = [...items].sort((a, b) => b.qty - a.qty).slice(0, 10);
    const topProfitable = [...items].sort((a, b) => b.profit - a.profit).slice(0, 10);

    return { topSelling, topProfitable };
  }, [state.orders, dateRange]);

  const COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#6366F1'];

  const TabButton = ({ id, label, icon: Icon }: { id: ReportType, label: string, icon: any }) => (
    <button
      onClick={() => setActiveTab(id)}
      className={`flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-medium transition-all ${
        activeTab === id 
          ? 'bg-primary text-white shadow-lg shadow-blue-200' 
          : 'bg-white text-text-muted hover:bg-gray-50 border border-transparent hover:border-gray-200'
      }`}
    >
      <Icon size={18} />
      {label}
    </button>
  );

  return (
    <div className="flex-1 h-screen overflow-y-auto bg-background p-8">
      <div className="flex justify-between items-center mb-8">
        <div>
          <h2 className="text-2xl font-bold text-text-main">Reports & Analytics</h2>
          <p className="text-text-muted">Comprehensive business insights</p>
        </div>
        
        <div className="flex gap-2 bg-white p-1 rounded-xl border border-border shadow-sm">
          {(['today', 'week', 'month', 'year', 'all'] as DateRange[]).map((range) => (
            <button
              key={range}
              onClick={() => setDateRange(range)}
              className={`px-4 py-1.5 rounded-lg text-sm font-medium capitalize transition-colors ${
                dateRange === range 
                  ? 'bg-gray-900 text-white' 
                  : 'text-text-muted hover:bg-gray-100'
              }`}
            >
              {range === 'all' ? 'All Time' : range}
            </button>
          ))}
        </div>
      </div>

      {/* Report Navigation */}
      <div className="flex gap-4 overflow-x-auto pb-4 mb-4">
        <TabButton id="sales" label="Sales Analysis" icon={ShoppingBag} />
        <TabButton id="profit" label="Profit & Loss" icon={TrendingUp} />
        <TabButton id="cashbook" label="Cash Book" icon={DollarSign} />
        <TabButton id="stock" label="Inventory Valuation" icon={Layers} />
        <TabButton id="items" label="Item Performance" icon={Package} />
      </div>

      {/* Content Area */}
      <div className="animate-[fadeIn_0.3s_ease-out]">
        
        {/* --- SALES VIEW --- */}
        {activeTab === 'sales' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-white p-6 rounded-2xl border border-border shadow-sm">
                <p className="text-text-muted text-sm mb-2">Total Revenue</p>
                <h3 className="text-3xl font-bold text-primary">{formatMoney(salesData.totalRevenue)}</h3>
              </div>
              <div className="bg-white p-6 rounded-2xl border border-border shadow-sm">
                <p className="text-text-muted text-sm mb-2">Total Transactions</p>
                <h3 className="text-3xl font-bold text-text-main">{salesData.totalOrders}</h3>
              </div>
              <div className="bg-white p-6 rounded-2xl border border-border shadow-sm">
                <p className="text-text-muted text-sm mb-2">Avg. Ticket Size</p>
                <h3 className="text-3xl font-bold text-text-main">{formatMoney(salesData.avgOrderValue)}</h3>
              </div>
            </div>

            <div className="bg-white p-6 rounded-2xl border border-border shadow-sm">
              <h3 className="font-bold text-lg mb-6">Revenue Trend</h3>
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={salesData.chartData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.3} />
                    <XAxis dataKey="name" tick={{fontSize: 12}} axisLine={false} tickLine={false} />
                    <YAxis tick={{fontSize: 12}} axisLine={false} tickLine={false} />
                    <Tooltip 
                       contentStyle={{borderRadius: '8px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)'}}
                       formatter={(value: any) => [formatMoney(value), 'Revenue']}
                    />
                    <Bar dataKey="value" fill="#3B82F6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {/* --- PROFIT VIEW --- */}
        {activeTab === 'profit' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-white p-6 rounded-2xl border border-border shadow-sm">
                <p className="text-text-muted text-sm mb-2">Gross Revenue</p>
                <h3 className="text-2xl font-bold text-text-main">{formatMoney(profitData.grossRevenue)}</h3>
              </div>
              <div className="bg-white p-6 rounded-2xl border border-border shadow-sm">
                <p className="text-text-muted text-sm mb-2">Net Profit</p>
                <h3 className="text-3xl font-bold text-emerald-600">{formatMoney(profitData.netProfit)}</h3>
              </div>
              <div className="bg-white p-6 rounded-2xl border border-border shadow-sm">
                <p className="text-text-muted text-sm mb-2">Profit Margin</p>
                <h3 className="text-3xl font-bold text-blue-600">{profitData.margin.toFixed(1)}%</h3>
              </div>
            </div>

            <div className="bg-white p-6 rounded-2xl border border-border shadow-sm">
              <h3 className="font-bold text-lg mb-6">Profit Trend</h3>
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={profitData.chartData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.3} />
                    <XAxis dataKey="name" tick={{fontSize: 12}} axisLine={false} tickLine={false} />
                    <YAxis tick={{fontSize: 12}} axisLine={false} tickLine={false} />
                    <Tooltip 
                       contentStyle={{borderRadius: '8px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)'}}
                       formatter={(value: any) => [formatMoney(value), 'Net Profit']}
                    />
                    <Line type="monotone" dataKey="value" stroke="#10B981" strokeWidth={3} dot={{r: 4}} activeDot={{r: 6}} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {/* --- CASHBOOK VIEW --- */}
        {activeTab === 'cashbook' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-white p-6 rounded-2xl border border-border shadow-sm">
                <p className="text-text-muted text-sm mb-2">Cash In</p>
                <h3 className="text-2xl font-bold text-emerald-600">+{formatMoney(cashbookData.cashIn)}</h3>
              </div>
              <div className="bg-white p-6 rounded-2xl border border-border shadow-sm">
                <p className="text-text-muted text-sm mb-2">Cash Out</p>
                <h3 className="text-2xl font-bold text-red-500">-{formatMoney(cashbookData.cashOut)}</h3>
              </div>
              <div className="bg-white p-6 rounded-2xl border border-border shadow-sm">
                <p className="text-text-muted text-sm mb-2">Net Flow</p>
                <h3 className={`text-2xl font-bold ${cashbookData.netFlow >= 0 ? 'text-primary' : 'text-orange-500'}`}>
                  {formatMoney(cashbookData.netFlow)}
                </h3>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
               <div className="bg-white p-6 rounded-2xl border border-border shadow-sm">
                  <h3 className="font-bold text-lg mb-4">Net Balance by Account</h3>
                  <div className="space-y-4">
                    {Object.entries(cashbookData.byAccount).map(([acc, val]) => (
                      <div key={acc} className="flex justify-between items-center p-3 bg-gray-50 rounded-xl">
                        <span className="capitalize font-medium text-text-main">{acc}</span>
                        <span className="font-bold text-text-main">{formatMoney(val)}</span>
                      </div>
                    ))}
                  </div>
               </div>
               <div className="bg-white p-6 rounded-2xl border border-border shadow-sm flex flex-col">
                  <h3 className="font-bold text-lg mb-4">Recent Ledger Entries</h3>
                  <div className="flex-1 overflow-auto max-h-60">
                    <table className="w-full text-left">
                      <thead className="text-xs uppercase text-text-muted bg-gray-50">
                        <tr>
                          <th className="px-3 py-2">Date</th>
                          <th className="px-3 py-2">Desc</th>
                          <th className="px-3 py-2 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {cashbookData.filteredEntries.slice(0, 5).map(e => (
                          <tr key={e.id} className="border-b border-gray-100 last:border-none">
                            <td className="px-3 py-2 text-sm text-text-muted">{formatDate(e.date)}</td>
                            <td className="px-3 py-2 text-sm font-medium">{e.description}</td>
                            <td className={`px-3 py-2 text-sm font-bold text-right ${e.type === 'credit' ? 'text-emerald-600' : 'text-red-500'}`}>
                              {e.type === 'credit' ? '+' : '-'}{formatMoney(e.amount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
               </div>
            </div>
          </div>
        )}

        {/* --- STOCK VIEW --- */}
        {activeTab === 'stock' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-white p-6 rounded-2xl border border-border shadow-sm">
                <p className="text-text-muted text-sm mb-2">Total Inventory Cost</p>
                <h3 className="text-2xl font-bold text-text-main">{formatMoney(stockData.totalValuation)}</h3>
              </div>
              <div className="bg-white p-6 rounded-2xl border border-border shadow-sm">
                <p className="text-text-muted text-sm mb-2">Total Retail Value</p>
                <h3 className="text-2xl font-bold text-text-main">{formatMoney(stockData.totalRetailValue)}</h3>
              </div>
              <div className="bg-white p-6 rounded-2xl border border-border shadow-sm">
                <p className="text-text-muted text-sm mb-2">Potential Profit</p>
                <h3 className="text-2xl font-bold text-emerald-600">{formatMoney(stockData.potentialProfit)}</h3>
              </div>
            </div>

            <div className="bg-white p-6 rounded-2xl border border-border shadow-sm">
              <h3 className="font-bold text-lg mb-6">Stock Value by Category</h3>
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stockData.pieData} layout="vertical" margin={{left: 40}}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} opacity={0.3} />
                    <XAxis type="number" tick={{fontSize: 12}} axisLine={false} tickLine={false} hide />
                    <YAxis dataKey="name" type="category" tick={{fontSize: 12, fill: '#4B5563'}} axisLine={false} tickLine={false} width={100} />
                    <Tooltip 
                       contentStyle={{borderRadius: '8px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)'}}
                       formatter={(value: any) => [formatMoney(value), 'Value']}
                    />
                    <Bar dataKey="value" fill="#8B5CF6" radius={[0, 4, 4, 0]} barSize={32}>
                      {stockData.pieData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {/* --- ITEMS VIEW --- */}
        {activeTab === 'items' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white p-6 rounded-2xl border border-border shadow-sm">
              <h3 className="font-bold text-lg mb-4 text-text-main">Top 10 Best Selling Items</h3>
              <div className="overflow-hidden">
                <table className="w-full text-left">
                  <thead className="text-xs font-bold text-text-muted uppercase bg-gray-50 border-b border-gray-100">
                    <tr>
                      <th className="px-4 py-3">Item</th>
                      <th className="px-4 py-3 text-right">Qty Sold</th>
                      <th className="px-4 py-3 text-right">Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {itemData.topSelling.map((item, i) => (
                      <tr key={i} className="hover:bg-gray-50/50">
                        <td className="px-4 py-3 text-sm font-medium text-text-main truncate max-w-[150px]">{item.name}</td>
                        <td className="px-4 py-3 text-sm text-right">{item.qty}</td>
                        <td className="px-4 py-3 text-sm text-right font-bold">{formatMoney(item.revenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white p-6 rounded-2xl border border-border shadow-sm">
              <h3 className="font-bold text-lg mb-4 text-text-main">Top 10 Most Profitable Items</h3>
              <div className="overflow-hidden">
                <table className="w-full text-left">
                  <thead className="text-xs font-bold text-text-muted uppercase bg-gray-50 border-b border-gray-100">
                    <tr>
                      <th className="px-4 py-3">Item</th>
                      <th className="px-4 py-3 text-right">Qty</th>
                      <th className="px-4 py-3 text-right">Total Profit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {itemData.topProfitable.map((item, i) => (
                      <tr key={i} className="hover:bg-gray-50/50">
                        <td className="px-4 py-3 text-sm font-medium text-text-main truncate max-w-[150px]">{item.name}</td>
                        <td className="px-4 py-3 text-sm text-right">{item.qty}</td>
                        <td className="px-4 py-3 text-sm text-right font-bold text-emerald-600">{formatMoney(item.profit)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};
