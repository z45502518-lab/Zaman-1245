
import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useStore } from '../context/StoreContext';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { Order, CartItem, Product, PaymentMethod, PaymentRecord } from '../types';
import { Edit2, Trash2, X, Save, Search, Clock, CheckCircle, Printer, ArrowRight, AlertTriangle, Package, Percent, DollarSign, User, ChevronLeft, ChevronRight } from 'lucide-react';
import { Financial } from '../utils/math';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

// Helper for date comparison ignoring time
const isSameDay = (d1: string | Date, d2: string | Date) => {
  const date1 = new Date(d1);
  const date2 = new Date(d2);
  return (
    date1.getFullYear() === date2.getFullYear() &&
    date1.getMonth() === date2.getMonth() &&
    date1.getDate() === date2.getDate()
  );
};

export const History = () => {
  const { state, dispatch } = useStore();
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  
  // --- STATE FOR ADVANCED EDIT MODAL ---
  const [editItems, setEditItems] = useState<CartItem[]>([]);
  const [editDiscount, setEditDiscount] = useState(0);
  const [editTaxRate, setEditTaxRate] = useState(0);
  
  // Payment Editing State
  const [editPaymentStatus, setEditPaymentStatus] = useState<'completed' | 'pending' | 'partial' | 'refunded'>('completed');
  const [editAmountPaid, setEditAmountPaid] = useState<number>(0);
  const [editCustomerName, setEditCustomerName] = useState('');
  const [editPaymentMethod, setEditPaymentMethod] = useState<PaymentMethod>('cash');
  const [searchCustomer, setSearchCustomer] = useState('');
  const [showCustomerList, setShowCustomerList] = useState(false);

  // Delete Confirmation State
  const [transactionToDelete, setTransactionToDelete] = useState<Order | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'completed' | 'pending' | 'partial' | 'refunded'>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  // Chart Data (Last 7 Orders)
  const chartData = state.orders.slice(0, 7).map((order) => ({
    name: `Order #${order.id.substring(0, 4)}`,
    total: order.total
  })).reverse();

  // --- STATS CALCULATION ---
  const pendingTotal = useMemo(() => {
    return state.orders
      .filter(o => o.status === 'pending' || o.status === 'partial')
      .reduce((sum, o) => {
        const balance = Math.max(0, o.total - o.amountPaid);
        return sum + balance;
      }, 0);
  }, [state.orders]);

  const todayTotal = useMemo(() => {
    const today = new Date();
    return state.ledger
      .filter(entry => 
        entry.type === 'credit' && 
        entry.status === 'cleared' && 
        entry.orderId && 
        isSameDay(entry.date, today) 
      )
      .reduce((sum, entry) => sum + entry.amount, 0);
  }, [state.ledger]);

  const formatMoney = (amount: number) => `PKR ${amount.toLocaleString()}`;

  const editTotals = useMemo(() => {
    const subtotal = editItems.reduce((acc, item) => Financial.add(acc, Financial.lineTotal(item.price, item.qty)), 0);
    const discountAmount = Financial.percent(subtotal, editDiscount);
    const afterDiscount = Financial.sub(subtotal, discountAmount);
    const tax = Financial.percent(afterDiscount, editTaxRate);
    const total = Financial.add(afterDiscount, tax);
    
    // Calculate balance based on edited amount paid
    const paid = editAmountPaid;
    const balance = Math.max(0, total - paid);

    return { subtotal, discountAmount, tax, total, balance };
  }, [editItems, editDiscount, editTaxRate, editAmountPaid]);

  // Effect to sync payment status with amount paid when total changes or status changes manually
  useEffect(() => {
      if (editPaymentStatus === 'completed') {
          setEditAmountPaid(editTotals.total);
      } else if (editPaymentStatus === 'pending') {
          setEditAmountPaid(0);
      }
      // partial keeps user input
  }, [editTotals.total, editPaymentStatus]);

  const handleOpenEdit = (order: Order) => {
    setEditingOrder({ ...order }); 
    setEditItems([...order.items]); 
    setEditDiscount(order.discountPercent);
    setEditTaxRate(order.taxRate || 0);
    
    // Payment State Init
    setEditPaymentStatus(order.status);
    setEditAmountPaid(order.amountPaid);
    setEditCustomerName(order.customerName || 'Walk-in Customer');
    setEditPaymentMethod(order.paymentMethod);
    setSearchCustomer('');
  };

  const updateEditItem = (id: string, field: 'qty' | 'price' | 'unitType', value: any) => {
    setEditItems(editItems.map(i => {
        if (i.id !== id) return i;
        
        let updates: Partial<CartItem> = {};
        
        if (field === 'qty') {
            updates.qty = Number(value);
        } else if (field === 'price') {
            updates.price = Number(value);
            // Also set manualPrice to prevent recalculations elsewhere overriding this
            updates.manualPrice = Number(value);
        }
        return { ...i, ...updates };
    }));
  };

  const handleDeleteOrder = () => {
      if (transactionToDelete) {
          dispatch({ type: 'DELETE_ORDER', payload: transactionToDelete.id });
          setTransactionToDelete(null);
      }
  };

  const handleSaveUpdate = () => {
    if (editingOrder) {
      // Validation for Unpaid/Partial on Walk-in
      if ((editPaymentStatus === 'pending' || editPaymentStatus === 'partial') && 
          (editCustomerName.trim() === 'Walk-in Customer' || !editCustomerName.trim())) {
          dispatch({ type: 'ADD_TOAST', payload: { message: 'Please select a Customer for unpaid transactions.', type: 'error' } });
          return;
      }

      // Reconstruct Payment History based on Status
      let newPaymentHistory: PaymentRecord[] = [];
      const now = new Date().toISOString();
      const originalDate = editingOrder.date; 
      
      if (editPaymentStatus === 'completed') {
          newPaymentHistory = [{
              id: Math.random().toString(36).substr(2, 9),
              date: originalDate,
              amount: editTotals.total,
              method: editPaymentMethod,
              balanceSnapshot: { previousPending: editTotals.total, newPending: 0 }
          }];
      } else if (editPaymentStatus === 'partial') {
          newPaymentHistory = [{
              id: Math.random().toString(36).substr(2, 9),
              date: originalDate,
              amount: editAmountPaid,
              method: editPaymentMethod,
              balanceSnapshot: { previousPending: editTotals.total, newPending: editTotals.total - editAmountPaid }
          }];
      } else if (editPaymentStatus === 'pending') {
          newPaymentHistory = []; // No payments
      }

      const updatedOrder: Order = {
        ...editingOrder,
        items: editItems,
        subtotal: editTotals.subtotal,
        discountPercent: editDiscount,
        discountAmount: editTotals.discountAmount,
        taxRate: editTaxRate,
        tax: editTotals.tax,
        total: editTotals.total,
        status: editPaymentStatus,
        amountPaid: editAmountPaid,
        customerName: editCustomerName,
        paymentMethod: editPaymentMethod,
        paymentHistory: newPaymentHistory
      };

      dispatch({ type: 'UPDATE_ORDER', payload: updatedOrder });
      setEditingOrder(null);
    }
  };

  const existingCustomers = useMemo(() => {
    const names = new Set<string>();
    state.orders.forEach(o => {
        if(o.customerName && o.customerName !== 'Walk-in Customer') names.add(o.customerName);
    });
    return Array.from(names).sort();
  }, [state.orders]);

  const filteredCustomers = existingCustomers.filter(name => 
      name.toLowerCase().includes(searchCustomer.toLowerCase())
  );

  // --- PDF GENERATOR ---
  const handlePrintReceipt = (order: Order) => {
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.width;

    // Header
    doc.setFontSize(18);
    doc.text('Danial POS - Receipt', pageWidth / 2, 15, { align: 'center' });
    
    doc.setFontSize(10);
    doc.text(`Order ID: #${order.id}`, 14, 25);
    doc.text(`Date: ${new Date(order.date).toLocaleString()}`, 14, 30);
    doc.text(`Customer: ${order.customerName || 'Walk-in'}`, pageWidth - 14, 25, { align: 'right' });
    doc.text(`Payment: ${order.paymentMethod.toUpperCase()}`, pageWidth - 14, 30, { align: 'right' });

    // Table Columns
    const columns = ['Item', 'Qty', 'Price', 'Total'];

    // Table Rows
    const rows = order.items.map(item => {
      const lineTotal = Financial.lineTotal(item.price, item.qty);
      return [
        item.name,
        item.qty,
        item.price.toLocaleString(),
        lineTotal.toLocaleString()
      ];
    });

    // Generate Table
    autoTable(doc, {
      head: [columns],
      body: rows,
      startY: 35,
      theme: 'grid',
      headStyles: { fillColor: [59, 130, 246] },
      styles: { fontSize: 9 },
    });

    // Footer Calculations
    const finalY = (doc as any).lastAutoTable.finalY + 10;
    const balance = order.total - order.amountPaid;
    
    const formatMoney = (amount: number) => `PKR ${amount.toLocaleString()}`;

    doc.setFontSize(10);
    doc.text(`Subtotal: ${formatMoney(order.subtotal)}`, pageWidth - 14, finalY, { align: 'right' });
    
    let currentY = finalY + 5;
    if (order.discountAmount > 0) {
      doc.text(`Discount: -${formatMoney(order.discountAmount)}`, pageWidth - 14, currentY, { align: 'right' });
      currentY += 5;
    }
    
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text(`Total Bill: ${formatMoney(order.total)}`, pageWidth - 14, currentY, { align: 'right' });
    currentY += 6;
    
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`Paid: ${formatMoney(order.amountPaid)}`, pageWidth - 14, currentY, { align: 'right' });
    currentY += 5;
    
    if (balance > 0) {
      doc.setTextColor(220, 38, 38); // Red
      doc.text(`Balance Due: ${formatMoney(balance)}`, pageWidth - 14, currentY, { align: 'right' });
      doc.setTextColor(0, 0, 0); // Reset
    } else {
      doc.setTextColor(22, 163, 74); // Green
      doc.text(`Status: Cleared`, pageWidth - 14, currentY, { align: 'right' });
      doc.setTextColor(0, 0, 0);
    }

    doc.save(`Receipt_Order_${order.id}.pdf`);
  };

  const filteredOrders = useMemo(() => {
    const list = state.orders.filter(order => {
      const matchesSearch = 
        order.id.toLowerCase().includes(searchTerm.toLowerCase()) || 
        (order.customerName && order.customerName.toLowerCase().includes(searchTerm.toLowerCase()));
      const matchesStatus = filterStatus === 'all' || order.status === filterStatus;
      return matchesSearch && matchesStatus;
    });
    return list.sort((a, b) => parseInt(b.id) - parseInt(a.id));
  }, [state.orders, searchTerm, filterStatus]);

  // Reset pagination when filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, filterStatus]);

  const totalPages = Math.ceil(filteredOrders.length / itemsPerPage);
  const paginatedOrders = filteredOrders.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const calculateOrderProfit = (order: Order) => {
    const totalCost = order.items.reduce((sum, item) => sum + (item.costPrice * item.qty), 0);
    return order.total - totalCost;
  };

  return (
    <div className="flex-1 h-screen overflow-y-auto bg-background p-8 relative tabular-nums">
      
      {/* DELETE CONFIRMATION MODAL */}
      {transactionToDelete && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
           <div className="bg-white rounded-3xl p-8 max-w-sm w-full shadow-2xl animate-[scaleIn_0.2s] border border-red-100">
              <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center text-red-600 mb-6 mx-auto">
                 <Trash2 size={32} />
              </div>
              <h3 className="text-xl font-black text-center text-gray-900 mb-2">Delete Sale?</h3>
              <p className="text-center text-gray-500 mb-6 text-sm">
                 Are you sure you want to delete sale <strong>#{transactionToDelete.id}</strong>? 
                 <br/><br/>
                 <span className="bg-red-50 text-red-700 px-2 py-1 rounded font-bold text-xs">
                    CRITICAL: Stock will be returned to inventory.
                 </span>
              </p>
              <div className="flex gap-3">
                 <button onClick={() => setTransactionToDelete(null)} className="flex-1 py-3 rounded-xl border border-gray-200 font-bold text-gray-600 hover:bg-gray-50">Cancel</button>
                 <button onClick={handleDeleteOrder} className="flex-1 py-3 rounded-xl bg-red-600 text-white font-bold hover:bg-red-700 shadow-lg shadow-red-200">Delete Record</button>
              </div>
           </div>
        </div>
      )}

      {/* EDIT TRANSACTION MODAL */}
      {editingOrder && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
           <div className="bg-white rounded-3xl w-full max-w-4xl overflow-hidden shadow-2xl animate-[scaleIn_0.2s] flex flex-col max-h-[90vh]">
              <div className="bg-blue-600 p-6 flex justify-between items-center shrink-0">
                 <div>
                    <h3 className="text-white font-black text-xl">Edit Transaction #{editingOrder.id}</h3>
                    <p className="text-blue-100 text-xs mt-1">Modify details below. Stock & Ledger will auto-sync.</p>
                 </div>
                 <button onClick={() => setEditingOrder(null)} className="bg-white/20 p-2 rounded-full text-white hover:bg-white/30 transition-colors"><X size={20}/></button>
              </div>
              
              <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
                 {/* LEFT: Items List */}
                 <div className="lg:col-span-2 space-y-6">
                    <h4 className="font-bold text-gray-800 text-sm uppercase tracking-wide">Ordered Items</h4>
                    <table className="w-full text-left mb-6">
                        <thead className="bg-gray-50 text-xs font-bold text-gray-500 uppercase">
                        <tr>
                            <th className="px-4 py-3">Item Name</th>
                            <th className="px-4 py-3 w-24">Quantity</th>
                            <th className="px-4 py-3 w-32 text-right">Price</th>
                            <th className="px-4 py-3 w-32 text-right">Total</th>
                        </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                        {editItems.map((item) => (
                            <tr key={item.id}>
                                <td className="px-4 py-3 font-bold text-gray-700 text-sm">{item.name}</td>
                                <td className="px-4 py-3">
                                    <input 
                                        type="number" 
                                        min="1"
                                        value={item.qty}
                                        onChange={(e) => updateEditItem(item.id, 'qty', e.target.value)}
                                        className="w-full bg-gray-50 border border-gray-200 rounded-lg px-2 py-1 text-center font-bold focus:ring-2 focus:ring-blue-500/20 outline-none"
                                    />
                                </td>
                                <td className="px-4 py-3 text-right">
                                    <input 
                                        type="number" 
                                        min="0"
                                        value={item.price}
                                        onChange={(e) => updateEditItem(item.id, 'price', e.target.value)}
                                        className="w-full bg-gray-50 border border-gray-200 rounded-lg px-2 py-1 text-right font-bold focus:ring-2 focus:ring-blue-500/20 outline-none"
                                    />
                                </td>
                                <td className="px-4 py-3 text-right font-bold text-gray-900">
                                    {formatMoney(item.price * item.qty)}
                                </td>
                            </tr>
                        ))}
                        </tbody>
                    </table>

                    {/* Subtotal & Discount */}
                    <div className="bg-gray-50 p-4 rounded-xl space-y-3">
                        <div className="flex justify-between items-center">
                            <span className="font-bold text-gray-500 text-sm">Subtotal</span>
                            <span className="font-bold text-gray-900">{formatMoney(editTotals.subtotal)}</span>
                        </div>
                        <div className="flex justify-between items-center">
                            <span className="font-bold text-gray-500 text-sm flex items-center gap-2">
                                <Percent size={14} /> Discount (%)
                            </span>
                            <div className="flex items-center gap-2">
                                <input 
                                    type="number" 
                                    min="0" 
                                    max="100"
                                    value={editDiscount}
                                    onChange={(e) => setEditDiscount(Number(e.target.value))}
                                    className="w-16 bg-white border border-gray-200 rounded-lg px-2 py-1 text-right font-bold focus:ring-2 focus:ring-blue-500/20 outline-none"
                                />
                                <span className="text-red-500 font-bold text-sm">-{formatMoney(editTotals.discountAmount)}</span>
                            </div>
                        </div>
                        <div className="flex justify-between items-center border-t border-gray-200 pt-3">
                            <span className="font-black text-gray-900 text-lg">Total Bill</span>
                            <span className="font-black text-blue-600 text-2xl">{formatMoney(editTotals.total)}</span>
                        </div>
                    </div>
                 </div>

                 {/* RIGHT: Transaction Details */}
                 <div className="bg-white border-l border-gray-100 pl-6 flex flex-col gap-6">
                    <h4 className="font-bold text-gray-800 text-sm uppercase tracking-wide">Payment Details</h4>
                    
                    {/* 1. Payment Status */}
                    <div>
                        <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Status</label>
                        <select 
                            value={editPaymentStatus}
                            onChange={(e) => setEditPaymentStatus(e.target.value as any)}
                            className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:border-blue-500 outline-none font-bold text-gray-800"
                        >
                            <option value="completed">Paid (Completed)</option>
                            <option value="partial">Partial Payment</option>
                            <option value="pending">Unpaid (Pending)</option>
                        </select>
                    </div>

                    {/* 2. Amount Paid (Conditional) */}
                    {(editPaymentStatus === 'partial' || editPaymentStatus === 'completed') && (
                        <div>
                            <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Amount Paid</label>
                            <div className="relative">
                                <DollarSign size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"/>
                                <input 
                                    type="number"
                                    value={editAmountPaid}
                                    onChange={(e) => setEditAmountPaid(Number(e.target.value))}
                                    className="w-full pl-9 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:border-blue-500 outline-none font-bold text-gray-800"
                                />
                            </div>
                            {editPaymentStatus === 'partial' && (
                                <p className="text-xs text-red-500 font-bold mt-1 text-right">Due: {formatMoney(editTotals.balance)}</p>
                            )}
                        </div>
                    )}

                    {/* 3. Payment Method */}
                    {editPaymentStatus !== 'pending' && (
                        <div>
                            <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Payment Method</label>
                            <select 
                                value={editPaymentMethod}
                                onChange={(e) => setEditPaymentMethod(e.target.value as any)}
                                className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:border-blue-500 outline-none font-medium text-gray-800"
                            >
                                <option value="cash">Cash</option>
                                <option value="jazzcash">JazzCash</option>
                                <option value="bank">Bank Transfer</option>
                            </select>
                        </div>
                    )}

                    {/* 4. Customer Selection (Required for Unpaid/Partial) */}
                    <div>
                        <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Customer Account</label>
                        <div className="relative">
                            <User size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"/>
                            <input 
                                type="text"
                                value={editCustomerName}
                                onChange={(e) => { setEditCustomerName(e.target.value); setSearchCustomer(e.target.value); setShowCustomerList(true); }}
                                onFocus={() => setShowCustomerList(true)}
                                onBlur={() => setTimeout(() => setShowCustomerList(false), 200)}
                                className={`w-full pl-9 pr-4 py-3 bg-gray-50 border rounded-xl focus:border-blue-500 outline-none font-medium text-gray-800 ${
                                    (editPaymentStatus !== 'completed' && editCustomerName === 'Walk-in Customer') ? 'border-red-300 ring-2 ring-red-100' : 'border-gray-200'
                                }`}
                            />
                            {showCustomerList && searchCustomer && (
                                <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-gray-200 rounded-xl shadow-lg z-20 max-h-40 overflow-y-auto">
                                    {filteredCustomers.map((name, i) => (
                                        <div 
                                            key={i} 
                                            className="px-4 py-2 hover:bg-gray-50 cursor-pointer text-sm font-medium"
                                            onClick={() => setEditCustomerName(name)}
                                        >
                                            {name}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                        {(editPaymentStatus !== 'completed' && editCustomerName === 'Walk-in Customer') && (
                            <p className="text-xs text-red-500 mt-1 font-bold">Select a specific customer for khata.</p>
                        )}
                    </div>

                 </div>
              </div>

              <div className="p-6 bg-gray-50 border-t border-gray-200 flex justify-end gap-3 shrink-0">
                 <button onClick={() => setEditingOrder(null)} className="px-6 py-3 rounded-xl border border-gray-300 font-bold text-gray-600 hover:bg-gray-100">Cancel</button>
                 <button onClick={handleSaveUpdate} className="px-8 py-3 rounded-xl bg-blue-600 text-white font-bold hover:bg-blue-700 shadow-lg shadow-blue-200 flex items-center gap-2">
                    <Save size={18} /> Update Transaction
                 </button>
              </div>
           </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex justify-between items-end mb-6">
         <div><h2 className="text-2xl font-bold text-text-main">Transaction History</h2><p className="text-text-muted text-sm mt-1">Total {state.orders.length} records stored</p></div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 mb-8">
        <div className="lg:col-span-3 bg-surface rounded-2xl p-6 border border-border shadow-sm"><h3 className="text-lg font-semibold text-text-main mb-4">Recent Sales Performance</h3><div className="h-48 w-full">{chartData.length > 0 ? (<ResponsiveContainer width="100%" height="100%"><BarChart data={chartData}><XAxis dataKey="name" tick={{fontSize: 12}} tickLine={false} axisLine={false} /><YAxis tick={{fontSize: 12}} tickLine={false} axisLine={false} /><Tooltip cursor={{fill: '#f3f4f6'}} contentStyle={{borderRadius: '8px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.05)'}} formatter={(value: number) => [`PKR ${value.toLocaleString()}`, 'Total']}/><Bar dataKey="total" radius={[4, 4, 0, 0]}>{chartData.map((entry, index) => (<Cell key={`cell-${index}`} fill="#3B82F6" />))}</Bar></BarChart></ResponsiveContainer>) : (<div className="h-full flex items-center justify-center text-text-muted">No data available</div>)}</div></div>
        <div className="space-y-4 flex flex-col"><div className="bg-orange-50 p-5 rounded-2xl border border-orange-100 flex flex-col justify-center flex-1"><div className="flex items-center gap-2 mb-2 text-orange-700"><Clock size={20} /><span className="font-bold text-xs uppercase">Net Receivables</span></div><p className="text-2xl font-bold text-orange-800">{formatMoney(pendingTotal)}</p></div><div className="bg-emerald-50 p-5 rounded-2xl border border-emerald-100 flex flex-col justify-center flex-1"><div className="flex items-center gap-2 mb-2 text-emerald-700"><CheckCircle size={20} /><span className="font-bold text-xs uppercase">Collected Today</span></div><p className="text-2xl font-bold text-emerald-800">{formatMoney(todayTotal)}</p></div></div>
      </div>

      <div className="flex flex-col sm:flex-row gap-4 mb-6">
        <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} /><input type="text" placeholder="Search customer or Order ID..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="w-full pl-10 pr-4 py-2.5 bg-white border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-sm shadow-sm" /></div>
        <div className="flex gap-2 overflow-x-auto">{['all', 'completed', 'partial', 'pending', 'refunded'].map(status => (<button key={status} onClick={() => setFilterStatus(status as any)} className={`px-4 py-2 rounded-xl text-sm font-medium capitalize transition-colors border ${filterStatus === status ? 'bg-primary text-white border-primary shadow-sm' : 'bg-white text-text-muted border-border hover:bg-gray-50'}`}>{status}</button>))}</div>
      </div>

      <div className="bg-surface rounded-2xl border border-border shadow-sm overflow-hidden flex flex-col min-h-[500px]">
        <div className="flex-1">
          <table className="w-full text-left">
            <thead className="bg-gray-50 border-b border-border text-xs font-semibold text-text-muted uppercase">
              <tr>
                <th className="px-6 py-4">Order ID</th>
                <th className="px-6 py-4">Customer</th>
                <th className="px-6 py-4">Total Bill</th>
                <th className="px-6 py-4 text-emerald-600">Realized Profit</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4 text-right">Payment Info</th>
                <th className="px-6 py-4 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {paginatedOrders.length > 0 ? (
                paginatedOrders.map((order) => {
                  const balance = order.total - order.amountPaid;
                  const profit = calculateOrderProfit(order);
                  return (
                  <tr key={order.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4"><p className="font-bold text-text-main">#{order.id}</p><p className="text-xs text-text-muted">{new Date(order.date).toLocaleDateString()}</p></td>
                    <td className="px-6 py-4"><span className="text-sm font-medium text-text-main">{order.customerName || 'Walk-in'}</span></td>
                    <td className="px-6 py-4 font-bold text-text-main">{formatMoney(order.total)}</td>
                    <td className="px-6 py-4 font-bold text-emerald-600">{formatMoney(profit)}</td>
                    <td className="px-6 py-4"><span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium capitalize ${order.status === 'completed' ? 'bg-green-100 text-green-800' : order.status === 'partial' ? 'bg-blue-100 text-blue-800' : 'bg-orange-100 text-orange-800'}`}>{order.status}</span></td>
                    <td className="px-6 py-4 text-right">
                        <div className="flex flex-col items-end gap-1">
                            <div className="flex items-center gap-2 text-xs font-medium">
                                <span className="text-emerald-700">Paid: {formatMoney(order.amountPaid)}</span>
                                <span className="text-gray-300">|</span>
                                <span className={`font-bold ${balance > 0 ? 'text-red-500' : 'text-gray-400'}`}>Left: {formatMoney(Math.max(0, balance))}</span>
                            </div>
                        </div>
                    </td>
                    <td className="px-6 py-4 text-center">
                      <div className="flex items-center justify-center gap-2">
                        <button onClick={() => handlePrintReceipt(order)} className="p-2 hover:bg-blue-50 text-gray-400 hover:text-blue-600 rounded-lg transition-colors" title="Download Receipt PDF"><Printer size={16} /></button>
                        <button onClick={() => handleOpenEdit(order)} className="p-2 hover:bg-gray-200 rounded-lg text-gray-400 hover:text-text-main transition-colors"><Edit2 size={16} /></button>
                        <button onClick={() => setTransactionToDelete(order)} className="p-2 hover:bg-red-50 text-gray-400 hover:text-red-500 rounded-lg transition-colors"><Trash2 size={16} /></button>
                      </div>
                    </td>
                  </tr>
                )})
              ) : (
                <tr><td colSpan={7} className="px-6 py-12 text-center text-text-muted">No records found</td></tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Controls */}
        {totalPages > 1 && (
          <div className="px-6 py-4 border-t border-border bg-gray-50 flex items-center justify-between">
             <div className="text-sm text-text-muted">
                Showing {Math.min((currentPage - 1) * itemsPerPage + 1, filteredOrders.length)} to {Math.min(currentPage * itemsPerPage, filteredOrders.length)} of {filteredOrders.length} results
             </div>
             <div className="flex items-center gap-2">
                <button 
                  onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                  disabled={currentPage === 1}
                  className="p-2 rounded-lg bg-white border border-gray-200 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-100 transition-colors text-text-main"
                >
                  <ChevronLeft size={18} />
                </button>
                <span className="px-4 py-2 bg-white border border-gray-200 rounded-lg text-sm font-medium text-text-main">
                  Page {currentPage} of {totalPages}
                </span>
                <button 
                  onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                  disabled={currentPage === totalPages}
                  className="p-2 rounded-lg bg-white border border-gray-200 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-100 transition-colors text-text-main"
                >
                  <ChevronRight size={18} />
                </button>
             </div>
          </div>
        )}
      </div>
    </div>
  );
};
