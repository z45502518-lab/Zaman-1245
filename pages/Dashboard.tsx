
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
  PieChart,
  Box,
  Wallet,
  Clock,
  Briefcase
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, PieChart as RePieChart, Pie, Cell as PieCell, Legend } from 'recharts';

export const Dashboard = () => {
  const { state, dispatch } = useStore();
  const [activeModal, setActiveModal] = useState<'revenue' | 'orders' | 'stock' | 'avg' | null>(null);

  const stats = useMemo(() => {
    // 1. Revenue & Profit
    let totalRevenue = 0;
    let todaySales = 0;
    let todayProfit = 0;
    let totalCostOfGoodsSold = 0;
    let totalPendingReceivables = 0; // Udhar
    const today = new Date();
    
    state.orders.forEach(order => {
      if (order.status !== 'refunded') {
        totalRevenue += order.total;
        
        // Calculate Pending (Udhar)
        const due = Math.max(0, order.total - order.amountPaid);
        totalPendingReceivables += due;

        // Calculate Today's Metrics
        const orderDate = new Date(order.date);
        const isToday = 
          orderDate.getDate() === today.getDate() &&
          orderDate.getMonth() === today.getMonth() &&
          orderDate.getFullYear() === today.getFullYear();

        if (isToday) {
          todaySales += order.amountPaid; // Cash collected today
          
          // Calculate Today's Profit (Estimated from Sales - Cost)
          let orderCost = 0;
          order.items.forEach(item => {
             orderCost += ((item.costPrice || 0) * (item.qty || 0));
          });
          todayProfit += (order.total - orderCost);
        }

        // Global Cost
        order.items.forEach(item => {
          totalCostOfGoodsSold += ((item.costPrice || 0) * (item.qty || 0));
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

    // 3. Stock Analysis & Retail Value
    let totalStockValue = 0; // Cost Basis
    let totalRetailValue = 0; // Potential Revenue (Selling Price)
    let totalBoxes = 0;
    let totalLoose = 0;

    state.products.forEach(p => {
        const costVal = (p.costPrice || 0) * (p.stock || 0);
        const retailVal = (p.price || 0) * (p.stock || 0);
        
        totalStockValue += costVal;
        totalRetailValue += retailVal;

        // Box vs Loose Logic
        if (p.packSize && p.packSize > 1) {
            const boxes = Math.floor(p.stock / p.packSize);
            const loose = p.stock % p.packSize;
            totalBoxes += boxes;
            totalLoose += loose;
        } else {
            totalLoose += p.stock;
        }
    });

    const futureProfit = totalRetailValue - totalStockValue;
    
    // Total Business Worth = Inventory Retail Value + Pending Debts
    const totalBusinessWorth = totalRetailValue + totalPendingReceivables;

    // Stock by Category
    const stockByCategoryMap: Record<string, number> = {};
    state.products.forEach(p => {
      stockByCategoryMap[p.category] = (stockByCategoryMap[p.category] || 0) + ((p.costPrice || 0) * (p.stock || 0));
    });
    const stockByCategory = Object.entries(stockByCategoryMap)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);

    // Top Value Items (High capital locked)
    const topValueItems = [...state.products]
      .sort((a, b) => ((b.costPrice || 0) * b.stock) - ((a.costPrice || 0) * a.stock))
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
      todayProfit,
      totalProfit,
      totalOrders, 
      avgOrderValue, 
      topProducts, 
      totalStockValue, 
      totalRetailValue,
      futureProfit,
      stockByCategory,
      topValueItems,
      ordersByStatus,
      totalCostOfGoodsSold,
      totalBoxes,
      totalLoose,
      totalPendingReceivables,
      totalBusinessWorth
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
          <p className="text-sm text-purple-600 font-bold uppercase mb-1">Total Retail Value</p>
          <p className="text-2xl font-bold text-purple-900">{formatCurrency(stats.totalRetailValue)}</p>
          <p className="text-xs text-purple-700 mt-1">Potential Revenue</p>
        </div>
        <div className="bg-orange-50 p-4 rounded-xl border border-orange-100">
          <p className="text-sm text-orange-600 font-bold uppercase mb-1">Future Profit</p>
          <p className="text-2xl font-bold text-orange-900">{formatCurrency(stats.futureProfit)}</p>
          <p className="text-xs text-orange-700 mt-1">If all stock sold</p>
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
                const potentialProfit = ((item.price || 0) - (item.costPrice || 0)) * (item.stock || 0);
                return (
                  <tr key={item.id}>
                    <td className="px-4 py-3 text-sm font-medium truncate max-w-[150px]">{item.name}</td>
                    <td className="px-4 py-3 text-sm text-center">{item.stock}</td>
                    <td className="px-4 py-3 text-sm font-bold text-right text-text-main">{formatCurrency((item.stock || 0) * (item.costPrice || 0))}</td>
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

      {/* Stock Summary Banner */}
      <div className="bg-indigo-900 text-white p-4 rounded-xl mb-8 flex items-center justify-between shadow-lg shadow-indigo-200">
         <div className="flex items-center gap-4">
            <div className="p-2 bg-white/10 rounded-lg">
               <Layers size={20} />
            </div>
            <span className="font-bold text-sm uppercase tracking-wider opacity-80">Inventory Summary</span>
         </div>
         <div className="flex items-center gap-8 text-sm font-medium">
            <span className="flex items-center gap-2">
               <Box size={16} className="text-indigo-300"/>
               {stats.totalBoxes.toLocaleString()} Whole Boxes
            </span>
            <span className="h-4 w-px bg-white/20"></span>
            <span className="flex items-center gap-2">
               <Package size={16} className="text-indigo-300"/>
               {stats.totalLoose.toLocaleString()} Loose Units
            </span>
         </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 gap-6 mb-8">
        
        {/* 1. Total Sales */}
        <div 
          onClick={() => setActiveModal('revenue')}
          className="bg-surface p-6 rounded-2xl border border-border shadow-sm transition-all hover:shadow-lg hover:border-primary/30 cursor-pointer group relative overflow-hidden"
        >
          <div className="flex justify-between items-start mb-4 relative z-10">
            <div className="p-3 bg-blue-50 text-primary rounded-xl group-hover:bg-primary group-hover:text-white transition-colors">
              <DollarSign size={24} />
            </div>
          </div>
          <p className="text-text-muted text-sm relative z-10 font-bold uppercase tracking-wider">Total Sales</p>
          <h3 className="text-2xl font-black text-text-main relative z-10 mt-1">{formatCurrency(stats.totalRevenue)}</h3>
        </div>

        {/* 2. Cash Profit Today */}
        <div className="bg-surface p-6 rounded-2xl border border-border shadow-sm transition-all hover:shadow-lg hover:border-emerald-500/30 cursor-pointer group relative overflow-hidden">
          <div className="flex justify-between items-start mb-4 relative z-10">
            <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl group-hover:bg-emerald-600 group-hover:text-white transition-colors">
              <TrendingUp size={24} />
            </div>
            <span className="text-[10px] font-bold bg-emerald-100 text-emerald-700 px-2 py-1 rounded uppercase">Today</span>
          </div>
          <p className="text-text-muted text-sm relative z-10 font-bold uppercase tracking-wider">Cash Profit (Today)</p>
          <h3 className="text-2xl font-black text-emerald-600 relative z-10 mt-1">{formatCurrency(stats.todayProfit)}</h3>
        </div>

        {/* 3. Future Profit (On Shelf) */}
        <div 
          onClick={() => setActiveModal('stock')}
          className="bg-surface p-6 rounded-2xl border border-border shadow-sm transition-all hover:shadow-lg hover:border-indigo-500/30 cursor-pointer group relative overflow-hidden"
        >
          <div className="flex justify-between items-start mb-4 relative z-10">
            <div className="p-3 bg-indigo-50 text-indigo-600 rounded-xl group-hover:bg-indigo-600 group-hover:text-white transition-colors">
              <Activity size={24} />
            </div>
          </div>
          <p className="text-text-muted text-sm relative z-10 font-bold uppercase tracking-wider">Future Profit</p>
          <h3 className="text-2xl font-black text-indigo-600 relative z-10 mt-1">{formatCurrency(stats.futureProfit)}</h3>
          <p className="text-[10px] text-text-muted relative z-10 font-bold mt-1 uppercase">On Shelf Inventory</p>
        </div>

        {/* 4. Total Retail Value */}
        <div 
          onClick={() => setActiveModal('stock')}
          className="bg-surface p-6 rounded-2xl border border-border shadow-sm transition-all hover:shadow-lg hover:border-purple-500/30 cursor-pointer group relative overflow-hidden"
        >
          <div className="flex justify-between items-start mb-4 relative z-10">
            <div className="p-3 bg-purple-50 text-purple-600 rounded-xl group-hover:bg-purple-600 group-hover:text-white transition-colors">
              <Wallet size={24} />
            </div>
          </div>
          <p className="text-text-muted text-sm relative z-10 font-bold uppercase tracking-wider">Total Retail Value</p>
          <h3 className="text-2xl font-black text-purple-600 relative z-10 mt-1">{formatCurrency(stats.totalRetailValue)}</h3>
        </div>

        {/* 5. Pending (Udhar) - NEW */}
        <div className="bg-surface p-6 rounded-2xl border border-orange-200 shadow-sm transition-all hover:shadow-lg hover:border-orange-400 cursor-pointer group relative overflow-hidden bg-orange-50/50">
          <div className="flex justify-between items-start mb-4 relative z-10">
            <div className="p-3 bg-orange-100 text-orange-600 rounded-xl group-hover:bg-orange-600 group-hover:text-white transition-colors">
              <Clock size={24} />
            </div>
          </div>
          <p className="text-orange-800 text-sm relative z-10 font-bold uppercase tracking-wider">Pending (Udhar)</p>
          <h3 className="text-2xl font-black text-orange-600 relative z-10 mt-1">{formatCurrency(stats.totalPendingReceivables)}</h3>
          <p className="text-[10px] text-orange-700 relative z-10 font-bold mt-1 uppercase">To Be Collected</p>
        </div>

        {/* 6. Total Business Worth - NEW */}
        <div className="bg-surface p-6 rounded-2xl border border-teal-200 shadow-sm transition-all hover:shadow-lg hover:border-teal-400 cursor-pointer group relative overflow-hidden bg-teal-50/50">
          <div className="flex justify-between items-start mb-4 relative z-10">
            <div className="p-3 bg-teal-100 text-teal-700 rounded-xl group-hover:bg-teal-700 group-hover:text-white transition-colors">
              <Briefcase size={24} />
            </div>
          </div>
          <p className="text-teal-900 text-sm relative z-10 font-bold uppercase tracking-wider">Total Business Worth</p>
          <h3 className="text-2xl font-black text-teal-800 relative z-10 mt-1">{formatCurrency(stats.totalBusinessWorth)}</h3>
          <p className="text-[10px] text-teal-700 relative z-10 font-bold mt-1 uppercase">Inventory + Receivables</p>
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
