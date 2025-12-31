
import React, { useState, useMemo } from 'react';
import { useStore } from '../context/StoreContext';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line, PieChart, Pie, Cell 
} from 'recharts';
import { 
  TrendingUp, DollarSign, ShoppingBag, Layers, Package, Search, ChevronLeft, ChevronRight
} from 'lucide-react';
import { Financial } from '../utils/math';

type ReportType = 'sales' | 'profit' | 'cashbook' | 'stock' | 'items';
type DateRange = 'today' | 'week' | 'month' | 'year' | 'all';

export const Reports = () => {
  const { state } = useStore();
  const [activeTab, setActiveTab] = useState<ReportType>('sales');
  const [dateRange, setDateRange] = useState<DateRange>('month');
  const [itemSearch, setItemSearch] = useState('');
  const [itemPage, setItemPage] = useState(1);
  const itemsPerPage = 10;

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  const formatMoney = (amount: any) => `PKR ${Number(amount).toLocaleString()}`;

  const filterDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    
    switch (dateRange) {
      case 'today': return date >= today;
      case 'week': return date >= new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
      case 'month': return date >= new Date(today.getFullYear(), today.getMonth(), 1);
      case 'year': return date >= new Date(today.getFullYear(), 0, 1);
      default: return true;
    }
  };

  const salesData = useMemo(() => {
    const filteredOrders = state.orders.filter(o => filterDate(o.date) && o.status !== 'refunded');
    const totalRevenue = filteredOrders.reduce((acc, o) => Financial.add(acc, o.total), 0);
    const chartMap: Record<string, number> = {};
    filteredOrders.forEach(o => {
      const key = formatDate(o.date);
      chartMap[key] = Financial.add(chartMap[key] || 0, o.total);
    });
    const chartData = Object.entries(chartMap).map(([name, value]) => ({ name, value }));
    return { totalRevenue, totalOrders: filteredOrders.length, chartData };
  }, [state.orders, dateRange]);

  const profitData = useMemo(() => {
    const filteredOrders = state.orders.filter(o => filterDate(o.date) && o.status !== 'refunded');
    let grossRevenue = 0;
    let costOfGoods = 0;
    filteredOrders.forEach(order => {
      grossRevenue = Financial.add(grossRevenue, order.total);
      order.items.forEach(item => {
        const mult = item.saleType === 'pack' ? (item.packSize || 1) : 1;
        costOfGoods = Financial.add(costOfGoods, Financial.lineTotal(item.costPrice * mult, item.qty));
      });
    });
    const netProfit = Financial.sub(grossRevenue, costOfGoods);
    return { grossRevenue, netProfit };
  }, [state.orders, dateRange]);

  const itemData = useMemo(() => {
    const filteredOrders = state.orders.filter(o => filterDate(o.date) && o.status !== 'refunded');
    const productStats: Record<string, { name: string, category: string, qty: number, revenue: number, profit: number }> = {};

    filteredOrders.forEach(order => {
      order.items.forEach(item => {
        if (!productStats[item.id]) {
          productStats[item.id] = { name: item.name, category: item.category, qty: 0, revenue: 0, profit: 0 };
        }
        const multiplier = item.saleType === 'pack' ? (item.packSize || 1) : 1;
        const lineRevenue = Financial.lineTotal(item.manualPrice !== undefined ? item.manualPrice : (item.price * multiplier), item.qty) - (item.itemDiscount || 0);
        const lineCost = Financial.lineTotal(item.costPrice * multiplier, item.qty);
        
        productStats[item.id].qty += item.qty;
        productStats[item.id].revenue = Financial.add(productStats[item.id].revenue, lineRevenue);
        productStats[item.id].profit = Financial.add(productStats[item.id].profit, lineRevenue - lineCost);
      });
    });

    let items = Object.values(productStats);
    if (itemSearch) items = items.filter(i => i.name.toLowerCase().includes(itemSearch.toLowerCase()));
    items.sort((a, b) => b.qty - a.qty);
    return items;
  }, [state.orders, dateRange, itemSearch]);

  const totalItemPages = Math.ceil(itemData.length / itemsPerPage);
  const paginatedItems = itemData.slice((itemPage - 1) * itemsPerPage, itemPage * itemsPerPage);

  const COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6'];

  const TabButton = ({ id, label, icon: Icon }: { id: ReportType, label: string, icon: any }) => (
    <button onClick={() => setActiveTab(id)} className={`flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-medium transition-all ${activeTab === id ? 'bg-primary text-white shadow-lg shadow-blue-200' : 'bg-white text-text-muted hover:bg-gray-50 border border-transparent'}`}>
      <Icon size={18} /> {label}
    </button>
  );

  return (
    <div className="flex-1 h-screen overflow-y-auto bg-background p-8">
      <div className="flex justify-between items-center mb-8">
        <div>
          <h2 className="text-2xl font-bold text-text-main">Reports & Analytics</h2>
          <p className="text-text-muted">Business performance summary</p>
        </div>
        <div className="flex gap-2 bg-white p-1 rounded-xl border border-border shadow-sm">
          {(['today', 'week', 'month', 'year', 'all'] as DateRange[]).map((range) => (
            <button key={range} onClick={() => setDateRange(range)} className={`px-4 py-1.5 rounded-lg text-sm font-medium capitalize transition-colors ${dateRange === range ? 'bg-primary text-white shadow-lg' : 'text-text-muted hover:bg-gray-100'}`}>
              {range === 'all' ? 'All Time' : range}
            </button>
          ))}
        </div>
      </div>

      <div className="flex gap-4 overflow-x-auto pb-4 mb-4">
        <TabButton id="sales" label="Sales" icon={ShoppingBag} />
        <TabButton id="items" label="Item Profitability" icon={Package} />
      </div>

      <div className="animate-[fadeIn_0.3s_ease-out]">
        {activeTab === 'sales' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-white p-6 rounded-2xl border border-border shadow-sm">
                <p className="text-text-muted text-sm mb-2">Total Revenue</p>
                <h3 className="text-3xl font-bold text-primary">{formatMoney(salesData.totalRevenue)}</h3>
              </div>
              <div className="bg-white p-6 rounded-2xl border border-border shadow-sm">
                <p className="text-text-muted text-sm mb-2">Total Realized Profit</p>
                <h3 className="text-3xl font-bold text-emerald-600">{formatMoney(profitData.netProfit)}</h3>
              </div>
            </div>
            <div className="bg-white p-6 rounded-2xl border border-border shadow-sm h-80">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={salesData.chartData}>
                  <XAxis dataKey="name" tick={{fontSize: 12}} />
                  <YAxis tick={{fontSize: 12}} />
                  <Tooltip formatter={(value: any) => [formatMoney(value), 'Revenue']} />
                  <Bar dataKey="value" fill="#3B82F6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {activeTab === 'items' && (
          <div className="space-y-6">
            <div className="bg-white p-4 rounded-2xl border border-border shadow-sm flex justify-between items-center">
               <h3 className="font-bold text-lg">Sales Performance</h3>
               <div className="relative w-64">
                 <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                 <input type="text" placeholder="Search item..." value={itemSearch} onChange={(e) => setItemSearch(e.target.value)} className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm" />
               </div>
            </div>
            <div className="bg-white rounded-2xl border border-border shadow-sm overflow-hidden">
               <table className="w-full text-left">
                 <thead className="bg-gray-50 border-b text-xs font-bold text-text-muted uppercase">
                    <tr>
                      <th className="px-6 py-4">Item Name</th>
                      <th className="px-6 py-4 text-right">Qty Sold</th>
                      <th className="px-6 py-4 text-right">Revenue</th>
                      <th className="px-6 py-4 text-right">Total Profit</th>
                      <th className="px-6 py-4 text-right">Margin</th>
                    </tr>
                 </thead>
                 <tbody className="divide-y divide-gray-50">
                    {paginatedItems.map((item, i) => (
                      <tr key={i} className="hover:bg-gray-50">
                         <td className="px-6 py-4 font-medium">{item.name}</td>
                         <td className="px-6 py-4 text-right font-bold">{item.qty}</td>
                         <td className="px-6 py-4 text-right">{formatMoney(item.revenue)}</td>
                         <td className="px-6 py-4 text-right font-bold text-emerald-600">{formatMoney(item.profit)}</td>
                         <td className="px-6 py-4 text-right text-blue-600 font-medium">{(item.revenue > 0 ? (item.profit / item.revenue) * 100 : 0).toFixed(1)}%</td>
                      </tr>
                    ))}
                 </tbody>
               </table>
               <div className="px-6 py-4 border-t flex items-center justify-between bg-gray-50">
                  <span className="text-xs text-text-muted">Page {itemPage} of {totalItemPages || 1}</span>
                  <div className="flex gap-2">
                     <button onClick={() => setItemPage(p => Math.max(1, p - 1))} disabled={itemPage === 1} className="p-2 bg-white border border-gray-200 rounded disabled:opacity-50"><ChevronLeft size={14}/></button>
                     <button onClick={() => setItemPage(p => Math.min(totalItemPages, p + 1))} disabled={itemPage === totalItemPages} className="p-2 bg-white border border-gray-200 rounded disabled:opacity-50"><ChevronRight size={14}/></button>
                  </div>
               </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
