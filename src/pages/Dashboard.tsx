
import React, { useState, useMemo } from 'react';
import { useStore } from '../context/StoreContext';
import { CategoryIcon } from '../components/CategoryIcon';
import { 
  DollarSign, 
  ShoppingBag, 
  TrendingUp, 
  Users, 
  ArrowUpRight,
  Layers,
  X,
  Package,
  Activity,
  PieChart
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, PieChart as RePieChart, Pie, Cell as PieCell, Legend } from 'recharts';

export const Dashboard = () => {
  const { state, dispatch } = useStore();
  const [activeModal, setActiveModal] = useState<'revenue' | 'orders' | 'stock' | 'avg' | null>(null);

  const stats = useMemo(() => {
    // 1. Revenue & Profit
    let totalRevenue = 0;
    let todaySales = 0;
    let totalCostOfGoodsSold = 0;
    const today = new Date();
    
    state.orders.forEach(order => {
      if (order.status !== 'refunded') {
        totalRevenue += order.total;
        
        // Calculate Today's Sales
        const orderDate = new Date(order.date);
        if (
          orderDate.getDate() === today.getDate() &&
          orderDate.getMonth() === today.getMonth() &&
          orderDate.getFullYear() === today.getFullYear()
        ) {
          todaySales += order.total;
        }

        // Calculate cost for this order to find profit
        order.items.forEach(item => {
          totalCostOfGoodsSold += (item.costPrice * item.qty);
        });
      }
    });
    const totalProfit = totalRevenue - totalCostOfGoodsSold;

    // 2. Orders
    const totalOrders = state.orders.length;
    const avgOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;
    const ordersByStatus = [
      { name: 'Completed', value: state.orders.filter(o => o.status === 'completed').length, color: '#10B981' },
      { name: 'Pending', value: state.orders.filter(o => o.status === 'pending').length, color: '#F59E0B' },
      { name: 'Refunded', value: state.orders.filter(o => o.status === 'refunded').length, color: '#EF4444' },
    ].filter(i => i.value > 0);

    // 3. Stock Analysis
    const totalStockValue = state.products.reduce((acc, p) => acc + (p.costPrice * p.stock), 0);
    const totalItemsCount = state.products.reduce((acc, p) => acc + p.stock, 0);
    
    // Stock by Category
    const stockByCategoryMap: Record<string, number> = {};
    state.products.forEach(p => {
      stockByCategoryMap[p.category] = (stockByCategoryMap[p.category] || 0) + (p.costPrice * p.stock);
    });
    const stockByCategory = Object.entries(stockByCategoryMap)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);

    // Top Value Items (High capital locked)
    const topValueItems = [...state.products]
      .sort((a, b) => (b.costPrice * b.stock) - (a.costPrice * a.stock))
      .slice(0, 5);
    
    // 4. Top Selling Products
    const productSales: Record<string, number> = {};
    state.orders.forEach(order => {
      if (order.status !== 'refunded') {
        order.items.forEach(item => {
          productSales[item.id] = (productSales[item.id] || 0) + item.qty;
        });
      }
    });

    const topProducts = Object.entries(productSales)
      .map(([id, qty]) => {
        const product = state.products.find(p => p.id === id);
        return product ? { ...product, soldQty: qty } : null;
      })
      .filter(Boolean)
      .sort((a, b) => (b?.soldQty || 0) - (a?.soldQty || 0))
      .slice(0, 4);

    return { 
      totalRevenue, 
      todaySales,
      totalProfit,
      totalOrders, 
      avgOrderValue, 
      topProducts, 
      totalStockValue, 
      totalItemsCount,
      stockByCategory,
      topValueItems,
      ordersByStatus,
      totalCostOfGoodsSold
    };
  }, [state.orders, state.products]);

  const chartData = state.orders
    .slice(0, 7)
    .map((order) => ({
      name: `Ord #${order.id.substr(0,4)}`,
      value: order.total
    }))
    .reverse();

  const formatCurrency = (val: number) => `PKR ${val.toLocaleString()}`;

  // --- MODAL CONTENT RENDERERS ---

  const renderRevenueBreakdown = () => (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4">
        <div className="bg-blue-50 p-4 rounded-xl border border-blue-100">
          <p className="text-sm text-blue-600 font-bold uppercase mb-1">Gross Revenue</p>
          <p className="text-2xl font-bold text-blue-900">{formatCurrency(stats.totalRevenue)}</p>
        </div>
        <div className="bg-emerald-50 p-4 rounded-xl border border-emerald-100">
          <p className="text-sm text-emerald-600 font-bold uppercase mb-1">Net Profit</p>
          <p className="text-2xl font-bold text-emerald-900">{formatCurrency(stats.totalProfit)}</p>
          <p className="text-xs text-emerald-700 mt-1">Margin: {stats.totalRevenue > 0 ? ((stats.totalProfit / stats.totalRevenue) * 100).toFixed(1) : 0}%</p>
        </div>
      </div>
      
      <div>
        <h4 className="font-bold text-text-main mb-3">Recent High Value Transactions</h4>
        <div className="bg-white border border-border rounded-xl overflow-hidden">
          <table className="w-full text-left">
            <thead className="bg-gray-50 text-xs font-bold text-text-muted uppercase">
              <tr>
                <th className="px-4 py-3">Order ID</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {state.orders
                .sort((a, b) => b.total - a.total)
                .slice(0, 5)
                .map(order => (
                <tr key={order.id}>
                  <td className="px-4 py-3 text-sm font-medium">#{order.id}</td>
                  <td className="px-4 py-3 text-sm text-text-muted">{new Date(order.date).toLocaleDateString()}</td>
                  <td className="px-4 py-3 text-sm font-bold text-right">{formatCurrency(order.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );

  const renderOrdersBreakdown = () => (
    <div className="space-y-6">
      <div className="flex items-center justify-center h-64">
         <ResponsiveContainer width="100%" height="100%">
            <RePieChart>
              <Pie
                data={stats.ordersByStatus}
                cx="50%"
                cy="50%"
                innerRadius={60}
                outerRadius={80}
                paddingAngle={5}
                dataKey="value"
              >
                {stats.ordersByStatus.map((entry, index) => (
                  <PieCell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip />
              <Legend />
            </RePieChart>
         </ResponsiveContainer>
      </div>
      
      <div className="grid grid-cols-3 gap-4 text-center">
         {stats.ordersByStatus.map(status => (
           <div key={status.name} className="p-3 rounded-xl border border-gray-100 bg-gray-50">
             <p className="text-xs font-bold text-text-muted uppercase">{status.name}</p>
             <p className="text-xl font-bold text-text-main">{status.value}</p>
           </div>
         ))}
      </div>
    </div>
  );

  const renderStockBreakdown = () => (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4">
        <div className="bg-purple-50 p-4 rounded-xl border border-purple-100">
          <p className="text-sm text-purple-600 font-bold uppercase mb-1">Total Valuation</p>
          <p className="text-2xl font-bold text-purple-900">{formatCurrency(stats.totalStockValue)}</p>
          <p className="text-xs text-purple-700 mt-1">Cost Basis</p>
        </div>
        <div className="bg-orange-50 p-4 rounded-xl border border-orange-100">
          <p className="text-sm text-orange-600 font-bold uppercase mb-1">Total Items</p>
          <p className="text-2xl font-bold text-orange-900">{stats.totalItemsCount}</p>
          <p className="text-xs text-orange-700 mt-1">Units in Stock</p>
        </div>
      </div>

      <div>
        <h4 className="font-bold text-text-main mb-3">Value by Category</h4>
        <div className="space-y-3">
          {stats.stockByCategory.map((cat, idx) => (
            <div key={cat.name} className="flex items-center gap-3 text-sm">
              <div className="w-24 font-medium text-text-muted truncate">{cat.name}</div>
              <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                <div 
                  className="h-full bg-primary rounded-full" 
                  style={{ width: `${(cat.value / stats.totalStockValue) * 100}%` }} 
                />
              </div>
              <div className="w-24 text-right font-bold">{formatCurrency(cat.value)}</div>
            </div>
          ))}
        </div>
      </div>

      <div>
        <h4 className="font-bold text-text-main mb-3">Most Valuable Inventory Items</h4>
        <div className="bg-white border border-border rounded-xl overflow-hidden">
           <table className="w-full text-left">
            <thead className="bg-gray-50 text-xs font-bold text-text-muted uppercase">
              <tr>
                <th className="px-4 py-3">Item</th>
                <th className="px-4 py-3 text-center">Stock</th>
                <th className="px-4 py-3 text-right">Total Value</th>
                <th className="px-4 py-3 text-right">Est. Profit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {stats.topValueItems.map(item => {
                const potentialProfit = (item.price - item.costPrice) * item.stock;
                return (
                  <tr key={item.id}>
                    <td className="px-4 py-3 text-sm font-medium truncate max-w-[150px]">{item.name}</td>
                    <td className="px-4 py-3 text-sm text-center">{item.stock}</td>
                    <td className="px-4 py-3 text-sm font-bold text-right text-text-main">{formatCurrency(item.stock * item.costPrice)}</td>
                    <td className="px-4 py-3 text-sm font-bold text-right text-emerald-600">
                      {formatCurrency(potentialProfit)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );


  return (
    <div className="flex-1 h-screen overflow-y-auto bg-background p-8">
      {/* Header */}
      <div className="flex justify-between items-center mb-8">
        <div>
          <h2 className="text-2xl font-bold text-text-main">Dashboard Overview</h2>
          <p className="text-text-muted">Welcome back, {state.user?.name}</p>
        </div>
        <div className="bg-white px-4 py-2 rounded-xl border border-border text-sm font-medium text-text-muted">
          {new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-6 mb-8">
        
        {/* Today's Sales Card */}
        <div className="bg-surface p-6 rounded-2xl border border-border shadow-sm transition-all hover:shadow-lg hover:border-indigo-500/30 cursor-pointer group relative overflow-hidden">
          <div className="flex justify-between items-start mb-4 relative z-10">
            <div className="p-3 bg-indigo-50 text-indigo-600 rounded-xl group-hover:bg-indigo-600 group-hover:text-white transition-colors">
              <TrendingUp size={24} />
            </div>
            <span className="flex items-center text-xs font-medium text-indigo-600 bg-indigo-50 px-2 py-1 rounded-lg">
              Today
            </span>
          </div>
          <p className="text-text-muted text-sm relative z-10">Today's Sales</p>
          <h3 className="text-2xl font-bold text-text-main relative z-10">{formatCurrency(stats.todaySales)}</h3>
          <div className="absolute right-0 bottom-0 opacity-5 transform translate-y-4 translate-x-4">
             <TrendingUp size={120} />
          </div>
        </div>

        {/* Revenue Card */}
        <div 
          onClick={() => setActiveModal('revenue')}
          className="bg-surface p-6 rounded-2xl border border-border shadow-sm transition-all hover:shadow-lg hover:border-primary/30 cursor-pointer group relative overflow-hidden"
        >
          <div className="flex justify-between items-start mb-4 relative z-10">
            <div className="p-3 bg-blue-50 text-primary rounded-xl group-hover:bg-primary group-hover:text-white transition-colors">
              <DollarSign size={24} />
            </div>
            <span className="flex items-center text-xs font-medium text-emerald-600 bg-emerald-50 px-2 py-1 rounded-lg">
              <TrendingUp size={12} className="mr-1" /> Profit: {formatCurrency(stats.totalProfit)}
            </span>
          </div>
          <p className="text-text-muted text-sm relative z-10">Total Revenue</p>
          <h3 className="text-2xl font-bold text-text-main relative z-10">{formatCurrency(stats.totalRevenue)}</h3>
          <div className="absolute right-0 bottom-0 opacity-5 transform translate-y-4 translate-x-4">
             <DollarSign size={120} />
          </div>
        </div>

        {/* Orders Card */}
        <div 
          onClick={() => setActiveModal('orders')}
          className="bg-surface p-6 rounded-2xl border border-border shadow-sm transition-all hover:shadow-lg hover:border-purple-500/30 cursor-pointer group relative overflow-hidden"
        >
          <div className="flex justify-between items-start mb-4 relative z-10">
            <div className="p-3 bg-purple-50 text-purple-600 rounded-xl group-hover:bg-purple-600 group-hover:text-white transition-colors">
              <ShoppingBag size={24} />
            </div>
            <span className="flex items-center text-xs font-medium text-purple-600 bg-purple-50 px-2 py-1 rounded-lg">
              <Activity size={12} className="mr-1" /> Active
            </span>
          </div>
          <p className="text-text-muted text-sm relative z-10">Total Orders</p>
          <h3 className="text-2xl font-bold text-text-main relative z-10">{stats.totalOrders}</h3>
          <div className="absolute right-0 bottom-0 opacity-5 transform translate-y-4 translate-x-4">
             <ShoppingBag size={120} />
          </div>
        </div>

        {/* Avg Value Card */}
        <div className="bg-surface p-6 rounded-2xl border border-border shadow-sm transition-all hover:shadow-lg hover:border-orange-500/30 cursor-pointer group">
          <div className="flex justify-between items-start mb-4">
            <div className="p-3 bg-orange-50 text-orange-600 rounded-xl group-hover:bg-orange-600 group-hover:text-white transition-colors">
              <Users size={24} />
            </div>
          </div>
          <p className="text-text-muted text-sm">Avg. Order Value</p>
          <h3 className="text-2xl font-bold text-text-main">{formatCurrency(stats.avgOrderValue)}</h3>
        </div>

         {/* Stock Card */}
         <div 
          onClick={() => setActiveModal('stock')}
          className="bg-surface p-6 rounded-2xl border border-border shadow-sm transition-all hover:shadow-lg hover:border-emerald-500/30 cursor-pointer group relative overflow-hidden"
        >
          <div className="flex justify-between items-start mb-4 relative z-10">
            <div className="p-3 bg-emerald-50 text-secondary rounded-xl group-hover:bg-secondary group-hover:text-white transition-colors">
              <Layers size={24} />
            </div>
            <span className="flex items-center text-xs font-medium text-emerald-600 bg-emerald-50 px-2 py-1 rounded-lg">
              <Package size={12} className="mr-1" /> {stats.totalItemsCount} Items
            </span>
          </div>
          <p className="text-text-muted text-sm relative z-10">Total Stock Value</p>
          <h3 className="text-2xl font-bold text-text-main relative z-10">{formatCurrency(stats.totalStockValue)}</h3>
          <div className="absolute right-0 bottom-0 opacity-5 transform translate-y-4 translate-x-4">
             <Layers size={120} />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Main Chart */}
        <div className="lg:col-span-2 bg-surface p-6 rounded-2xl border border-border shadow-sm">
          <div className="flex justify-between items-center mb-6">
            <h3 className="font-bold text-text-main text-lg">Recent Sales Trend</h3>
          </div>
          <div className="h-64 w-full">
             {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <XAxis dataKey="name" tick={{fontSize: 12, fill: '#6B7280'}} tickLine={false} axisLine={false} />
                  <YAxis tick={{fontSize: 12, fill: '#6B7280'}} tickLine={false} axisLine={false} />
                  <Tooltip 
                    cursor={{fill: '#F3F4F6'}}
                    contentStyle={{borderRadius: '12px', border: 'none', boxShadow: '0 4px 20px rgba(0,0,0,0.08)'}}
                    formatter={(value: number) => [formatCurrency(value), 'Revenue']}
                  />
                  <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                    {chartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill="#3B82F6" />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
             ) : (
               <div className="h-full flex items-center justify-center text-text-muted text-sm">
                 No sales data available yet.
               </div>
             )}
          </div>
        </div>

        {/* Top Products */}
        <div className="bg-surface p-6 rounded-2xl border border-border shadow-sm">
          <h3 className="font-bold text-text-main text-lg mb-6">Top Selling Items</h3>
          <div className="space-y-4">
            {stats.topProducts.length > 0 ? (
              stats.topProducts.map((product: any) => (
                <div key={product.id} className="flex items-center gap-3 p-3 hover:bg-gray-50 rounded-xl transition-colors">
                  <div className="w-10 h-10 rounded-lg bg-gray-100 flex items-center justify-center text-primary/70">
                     <CategoryIcon category={product.category} size={24} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="text-sm font-medium text-text-main truncate">{product.name}</h4>
                    <p className="text-xs text-text-muted">{product.soldQty} units sold</p>
                  </div>
                  <span className="text-sm font-bold text-text-main">{formatCurrency(product.price)}</span>
                </div>
              ))
            ) : (
              <div className="text-center text-text-muted text-sm py-8">
                No products sold yet.
              </div>
            )}
          </div>
          
          <button 
            onClick={() => dispatch({ type: 'NAVIGATE', payload: 'pos' })}
            className="w-full mt-6 py-3 rounded-xl border border-primary/20 text-primary font-medium hover:bg-blue-50 transition-colors text-sm"
          >
            Go to Point of Sale
          </button>
        </div>
      </div>

      {/* GENERIC BREAKDOWN MODAL */}
      {activeModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
           <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden animate-[scaleIn_0.2s_ease-out] border border-white/20 flex flex-col max-h-[90vh]">
             
             {/* Modal Header */}
             <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-white shrink-0">
                <div>
                  <h3 className="font-bold text-lg text-text-main capitalize">{activeModal} Breakdown</h3>
                  <p className="text-xs text-text-muted">Detailed analysis and metrics</p>
                </div>
                <button onClick={() => setActiveModal(null)} className="p-1 hover:bg-gray-100 rounded-full text-gray-500"><X size={20}/></button>
             </div>

             {/* Modal Body */}
             <div className="p-6 overflow-y-auto">
                {activeModal === 'revenue' && renderRevenueBreakdown()}
                {activeModal === 'orders' && renderOrdersBreakdown()}
                {activeModal === 'stock' && renderStockBreakdown()}
                {activeModal === 'avg' && <p className="text-center text-text-muted">Breakdown data available for Revenue, Orders and Stock.</p>}
             </div>
           </div>
        </div>
      )}
    </div>
  );
};
