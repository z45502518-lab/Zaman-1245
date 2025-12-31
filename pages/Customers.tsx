
import React, { useState, useMemo } from 'react';
import { useStore } from '../context/StoreContext';
import { User, Search, Clock, AlertCircle, Eye, ArrowRight, X, FileText, Download, Printer, Wallet, CheckCircle, TrendingUp, ChevronRight, Edit2, Save } from 'lucide-react';
import { Order, PaymentMethod, PaymentRecord } from '../types';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

interface CustomerSummary {
  name: string;
  totalOrders: number;
  totalDebt: number;
  totalPaid: number;
  pendingOrdersCount: number;
  orders: Order[];
}

interface LedgerRow {
  date: string;
  type: 'ORDER' | 'PAYMENT';
  description: string;
  debit: number;  // Amount Billed (Increases Balance)
  credit: number; // Amount Paid (Decreases Balance)
  balance: number; // Running Balance
  refId: string;
}

export const Customers = () => {
  const { state, dispatch } = useStore();
  const [searchTerm, setSearchTerm] = useState('');
  
  // Change: We store the ID/Name to derive the object dynamically, ensuring updates reflect immediately
  const [selectedCustomerName, setSelectedCustomerName] = useState<string | null>(null);

  // Edit Name State
  const [isEditingName, setIsEditingName] = useState(false);
  const [editedName, setEditedName] = useState('');

  // Payment Form State
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');

  // Aggregate Data
  const customers = useMemo(() => {
    const agg: Record<string, CustomerSummary> = {};

    state.orders.forEach(order => {
      if (order.status === 'refunded') return;
      
      const name = order.customerName || 'Walk-in Customer';
      const cleanName = name.trim();

      if (!agg[cleanName]) {
        agg[cleanName] = {
          name: cleanName,
          totalOrders: 0,
          totalDebt: 0,
          totalPaid: 0,
          pendingOrdersCount: 0,
          orders: []
        };
      }

      agg[cleanName].totalOrders++;
      agg[cleanName].totalPaid += order.amountPaid;
      
      const pendingAmount = Math.max(0, order.total - order.amountPaid);
      if (pendingAmount > 0) {
        agg[cleanName].totalDebt += pendingAmount;
        agg[cleanName].pendingOrdersCount++;
      }
      // Always push order to history for full ledger
      agg[cleanName].orders.push(order);
    });

    return Object.values(agg)
      .sort((a, b) => b.totalDebt - a.totalDebt); // Sort by highest debt
  }, [state.orders]);

  const filteredCustomers = customers.filter(c => 
    c.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // Derive selected customer from the fresh aggregated list
  const selectedCustomer = useMemo(() => {
    return selectedCustomerName ? customers.find(c => c.name === selectedCustomerName) || null : null;
  }, [customers, selectedCustomerName]);

  const formatMoney = (amount: number) => `PKR ${amount.toLocaleString()}`;

  const handleViewTransactions = (customer: CustomerSummary) => {
    setSelectedCustomerName(customer.name);
    setPaymentAmount(''); // Reset form
    setIsEditingName(false);
  };

  const handleSaveName = () => {
      if(selectedCustomer && editedName.trim() && editedName !== selectedCustomer.name) {
          dispatch({ 
              type: 'BATCH_UPDATE_CUSTOMER_NAME', 
              payload: { oldName: selectedCustomer.name, newName: editedName.trim() } 
          });
          setSelectedCustomerName(editedName.trim());
      }
      setIsEditingName(false);
  };

  const startEditingName = () => {
      if(selectedCustomer) {
          setEditedName(selectedCustomer.name);
          setIsEditingName(true);
      }
  };

  const handleAutoAdjustPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) return;

    const amountToReceive = Number(paymentAmount);
    if (amountToReceive <= 0) {
        dispatch({ type: 'ADD_TOAST', payload: { message: 'Enter a valid amount', type: 'error' } });
        return;
    }

    if (amountToReceive > selectedCustomer.totalDebt) {
        if(!confirm(`Amount (${formatMoney(amountToReceive)}) exceeds total debt (${formatMoney(selectedCustomer.totalDebt)}). Proceed anyway? Extra will not be credited.`)) {
            return;
        }
    }

    // FIFO Logic: Get pending orders sorted by date (Oldest first)
    const pendingOrders = selectedCustomer.orders
        .filter(o => o.total > o.amountPaid)
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    let wallet = amountToReceive;
    let paidCount = 0;

    for (const order of pendingOrders) {
        if (wallet <= 0) break;

        const due = order.total - order.amountPaid;
        const pay = Math.min(wallet, due); // Pay the due amount or whatever is left in wallet

        const newPayment: PaymentRecord = {
            id: Math.random().toString(36).substr(2, 9),
            date: new Date().toISOString(),
            amount: pay,
            method: paymentMethod,
            // Balance snapshot calculated in reducer
        };

        // Dispatch individual payment for this order
        dispatch({
            type: 'SAVE_PAYMENT',
            payload: {
                orderId: order.id,
                payment: newPayment
            }
        });

        wallet -= pay;
        paidCount++;
    }

    dispatch({ 
        type: 'ADD_TOAST', 
        payload: { 
            message: `Payment Received! Adjusted across ${paidCount} orders.`, 
            type: 'success' 
        } 
    });
    setPaymentAmount('');
  };

  // --- LEDGER GENERATION LOGIC ---
  const customerLedger = useMemo(() => {
    if (!selectedCustomer) return [];

    let rows: Omit<LedgerRow, 'balance'>[] = [];

    selectedCustomer.orders.forEach(order => {
      // 1. Debit: The Bill
      rows.push({
        date: order.date,
        type: 'ORDER',
        description: `Bill #${order.id}`,
        debit: order.total,
        credit: 0,
        refId: order.id
      });

      // 2. Credit: The Payments
      if (order.paymentHistory && order.paymentHistory.length > 0) {
        order.paymentHistory.forEach(payment => {
          rows.push({
            date: payment.date,
            type: 'PAYMENT',
            description: `Received (${payment.method})`,
            debit: 0,
            credit: payment.amount,
            refId: payment.id
          });
        });
      } else if (order.amountPaid > 0) {
        // Fallback for old data without payment history
        rows.push({
          date: order.date, // Assumes paid on order date
          type: 'PAYMENT',
          description: `Received (Legacy)`,
          debit: 0,
          credit: order.amountPaid,
          refId: `legacy-${order.id}`
        });
      }
    });

    // SEQUENCE WISE SORTING
    // Sort by Date, then by Type to ensure Bills appear before Payments if times match exactly
    rows.sort((a, b) => {
        const timeA = new Date(a.date).getTime();
        const timeB = new Date(b.date).getTime();
        
        // Primary Sort: Time
        if (timeA !== timeB) return timeA - timeB;
        
        // Secondary Sort: Order first, then Payment (Logic: Debt created -> Debt paid)
        if (a.type === 'ORDER' && b.type === 'PAYMENT') return -1;
        if (a.type === 'PAYMENT' && b.type === 'ORDER') return 1;
        
        return 0;
    });

    // Calculate Running Balance
    let runningBalance = 0;
    const fullLedger: LedgerRow[] = rows.map(row => {
      runningBalance += (row.debit - row.credit);
      return { ...row, balance: runningBalance };
    });

    return fullLedger;
  }, [selectedCustomer]);

  // --- PDF GENERATION ---
  const generateStatementPDF = () => {
    if (!selectedCustomer) return;

    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.width;

    // Header
    doc.setFontSize(22);
    doc.setFont('helvetica', 'bold');
    doc.text('STATEMENT', 14, 20);
    
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text('Danial Pharmacy & POS', 14, 26);
    doc.text(`Date: ${new Date().toLocaleDateString()}`, 14, 32);

    // Customer Info Box
    doc.setFillColor(245, 247, 250);
    doc.setDrawColor(220, 220, 220);
    doc.roundedRect(14, 40, pageWidth - 28, 28, 3, 3, 'FD');
    
    doc.setFontSize(11);
    doc.setTextColor(100, 100, 100);
    doc.text('Customer Account:', 20, 50);
    
    doc.setFontSize(16);
    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'bold');
    doc.text(selectedCustomer.name, 20, 58);
    
    doc.setFontSize(12);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(50, 50, 50);
    // Right side balance
    doc.text('Balance Due:', pageWidth - 60, 50);
    doc.setFontSize(18);
    doc.setTextColor(220, 38, 38); // Red
    doc.text(formatMoney(selectedCustomer.totalDebt), pageWidth - 60, 60);

    // Table
    const tableRows = customerLedger.map(row => [
      new Date(row.date).toLocaleDateString(),
      row.description,
      row.debit > 0 ? row.debit.toLocaleString() : '-',
      row.credit > 0 ? row.credit.toLocaleString() : '-',
      row.balance.toLocaleString()
    ]);

    autoTable(doc, {
      startY: 75,
      head: [['Date', 'Description', 'Bill (+)', 'Paid (-)', 'Balance']],
      body: tableRows,
      theme: 'grid',
      headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
      styles: { fontSize: 9, cellPadding: 3 },
      columnStyles: {
        2: { halign: 'right', textColor: [185, 28, 28] }, // Debit Red
        3: { halign: 'right', textColor: [21, 128, 61] }, // Credit Green
        4: { halign: 'right', fontStyle: 'bold' }
      },
      alternateRowStyles: { fillColor: [248, 250, 252] }
    });

    // Footer Summary
    const finalY = (doc as any).lastAutoTable.finalY + 15;
    doc.setFontSize(10);
    doc.setTextColor(100, 100, 100);
    doc.text('Thank you for your business.', pageWidth / 2, finalY, { align: 'center' });

    doc.save(`Statement_${selectedCustomer.name.replace(/\s+/g, '_')}.pdf`);
  };

  return (
    <div className="flex-1 h-screen overflow-y-auto bg-background p-8">
      
      <div className="flex justify-between items-center mb-8">
        <div>
          <h2 className="text-2xl font-bold text-text-main flex items-center gap-3">
            <div className="p-2 bg-blue-50 text-primary rounded-lg">
               <User size={24} />
            </div>
            Customer Khata (Balances)
          </h2>
          <p className="text-text-muted mt-1 ml-1">Track outstanding debts per customer</p>
        </div>
        
        <div className="relative w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
          <input 
            type="text" 
            placeholder="Search customer..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-white border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all text-sm shadow-sm"
          />
        </div>
      </div>

      {/* Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        {filteredCustomers.map((customer, index) => (
          <div 
            key={index}
            className={`bg-white rounded-2xl border p-5 shadow-sm transition-all hover:shadow-md group relative overflow-hidden ${customer.totalDebt > 0 ? 'border-orange-200' : 'border-gray-200'}`}
          >
            {customer.totalDebt > 0 && (
                <div className="absolute top-0 right-0 w-16 h-16 bg-gradient-to-br from-orange-100 to-transparent -mr-8 -mt-8 rounded-full" />
            )}

            <div className="flex items-start justify-between mb-4 relative z-10">
               <div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center text-lg font-bold text-gray-600 uppercase border border-white shadow-sm">
                  {customer.name.charAt(0)}
               </div>
               {customer.totalDebt > 0 ? (
                 <span className="bg-orange-50 text-orange-700 text-xs font-bold px-2 py-1 rounded-lg border border-orange-100 flex items-center gap-1">
                    <Clock size={12} /> Pending
                 </span>
               ) : (
                 <span className="bg-emerald-50 text-emerald-700 text-xs font-bold px-2 py-1 rounded-lg border border-emerald-100">
                    Cleared
                 </span>
               )}
            </div>

            <h3 className="text-lg font-bold text-text-main truncate mb-1" title={customer.name}>{customer.name}</h3>
            <p className="text-xs text-text-muted mb-4">{customer.totalOrders} total orders</p>

            <div className="space-y-3 relative z-10">
               <div className="flex justify-between items-center text-sm">
                  <span className="text-text-muted">Total Paid</span>
                  <span className="font-medium text-emerald-600">{formatMoney(customer.totalPaid)}</span>
               </div>
               <div className="flex justify-between items-center text-sm">
                  <span className="text-text-muted">Total Pending</span>
                  <span className={`font-bold text-lg ${customer.totalDebt > 0 ? 'text-orange-600' : 'text-gray-400'}`}>
                    {formatMoney(customer.totalDebt)}
                  </span>
               </div>
            </div>

            <div className="mt-5 pt-4 border-t border-gray-100">
               <button 
                 onClick={() => handleViewTransactions(customer)}
                 className="w-full py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-colors bg-white border border-gray-200 hover:bg-gray-50 text-text-main"
               >
                  <FileText size={16} /> View Ledger
               </button>
            </div>
          </div>
        ))}
      </div>

      {/* Empty State */}
      {filteredCustomers.length === 0 && (
        <div className="flex flex-col items-center justify-center h-96 text-text-muted">
           <AlertCircle size={48} className="mb-4 opacity-20" />
           <p className="font-medium">No customers found</p>
        </div>
      )}

      {/* LEDGER MODAL (Statement View) */}
      {selectedCustomer && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
           <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl overflow-hidden animate-[scaleIn_0.2s_ease-out] flex flex-col h-[90vh]">
              
              {/* Modal Header */}
              <div className="bg-white p-6 border-b border-gray-200 shrink-0 flex justify-between items-center">
                 <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center">
                       <FileText size={24} />
                    </div>
                    <div>
                       {isEditingName ? (
                           <div className="flex items-center gap-2">
                               <input 
                                   autoFocus
                                   type="text" 
                                   value={editedName} 
                                   onChange={(e) => setEditedName(e.target.value)}
                                   className="border border-blue-300 rounded px-2 py-1 text-lg font-bold outline-none focus:ring-2 focus:ring-blue-100"
                               />
                               <button onClick={handleSaveName} className="p-1.5 bg-green-100 text-green-700 rounded hover:bg-green-200"><Save size={18}/></button>
                               <button onClick={() => setIsEditingName(false)} className="p-1.5 bg-gray-100 text-gray-600 rounded hover:bg-gray-200"><X size={18}/></button>
                           </div>
                       ) : (
                           <div className="flex items-center gap-2 group">
                                <h3 className="font-bold text-xl text-text-main">{selectedCustomer.name}</h3>
                                <button onClick={startEditingName} className="text-gray-300 hover:text-blue-500 opacity-0 group-hover:opacity-100 transition-all p-1">
                                    <Edit2 size={14} />
                                </button>
                           </div>
                       )}
                       <p className="text-sm text-text-muted">Customer Account Ledger</p>
                    </div>
                 </div>
                 <div className="flex items-center gap-3">
                    <button 
                      onClick={generateStatementPDF}
                      className="px-4 py-2 bg-white border border-gray-300 hover:bg-gray-50 text-text-main rounded-xl text-sm font-bold flex items-center gap-2 transition-colors"
                    >
                       <Download size={16} /> Statement PDF
                    </button>
                    <button onClick={() => setSelectedCustomerName(null)} className="p-2 hover:bg-gray-100 rounded-full text-gray-500 transition-colors"><X size={20}/></button>
                 </div>
              </div>

              {/* Payment & Summary Section */}
              <div className="bg-gray-50 p-6 border-b border-gray-200 shrink-0 flex flex-col gap-6">
                 
                 {/* Auto-Adjust Payment Form */}
                 {selectedCustomer.totalDebt > 0 && (
                    <div className="bg-white p-4 rounded-xl border border-blue-100 shadow-sm ring-1 ring-blue-500/10">
                        <h4 className="text-sm font-bold text-blue-800 mb-3 flex items-center gap-2">
                            <Wallet size={16} /> Receive Payment
                        </h4>
                        <form onSubmit={handleAutoAdjustPayment} className="flex gap-3 items-end">
                            <div className="flex-1">
                                <label className="text-xs font-semibold text-text-muted uppercase mb-1 block">Amount</label>
                                <input 
                                    type="number"
                                    min="1"
                                    placeholder="Enter Amount Received"
                                    value={paymentAmount}
                                    onChange={(e) => setPaymentAmount(e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500/20 outline-none text-sm font-bold"
                                />
                            </div>
                            <div className="w-32">
                                <label className="text-xs font-semibold text-text-muted uppercase mb-1 block">Method</label>
                                <select 
                                    value={paymentMethod}
                                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500/20 outline-none text-sm"
                                >
                                    <option value="cash">Cash</option>
                                    <option value="jazzcash">JazzCash</option>
                                    <option value="bank">Bank</option>
                                </select>
                            </div>
                            <button 
                                type="button"
                                onClick={() => setPaymentAmount(selectedCustomer.totalDebt.toString())}
                                className="px-3 py-2 border border-gray-300 text-gray-600 rounded-lg text-xs font-bold hover:bg-gray-50 transition-colors h-[38px]"
                            >
                                Full Debt
                            </button>
                            <button 
                                type="submit"
                                className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 rounded-lg text-sm font-bold transition-colors h-[38px] flex items-center gap-2"
                            >
                                <CheckCircle size={16} /> Confirm
                            </button>
                        </form>
                    </div>
                 )}

                 {/* Stats Cards */}
                 <div className="grid grid-cols-3 gap-4">
                    <div className="bg-white p-3 rounded-lg border border-gray-200 shadow-sm">
                        <p className="text-xs text-text-muted uppercase font-bold">Invoiced</p>
                        <p className="text-lg font-bold text-gray-800">{formatMoney(selectedCustomer.totalPaid + selectedCustomer.totalDebt)}</p>
                    </div>
                    <div className="bg-white p-3 rounded-lg border border-gray-200 shadow-sm">
                        <p className="text-xs text-text-muted uppercase font-bold">Received</p>
                        <p className="text-lg font-bold text-emerald-600">{formatMoney(selectedCustomer.totalPaid)}</p>
                    </div>
                    <div className="bg-white p-3 rounded-lg border border-gray-200 shadow-sm">
                        <p className="text-xs text-text-muted uppercase font-bold">Balance Due</p>
                        <p className={`text-lg font-bold ${selectedCustomer.totalDebt > 0 ? 'text-red-600' : 'text-gray-400'}`}>{formatMoney(selectedCustomer.totalDebt)}</p>
                    </div>
                 </div>
              </div>

              {/* Ledger Table */}
              <div className="flex-1 overflow-y-auto p-0">
                 <table className="w-full text-left border-collapse">
                    <thead className="bg-gray-100 text-xs font-bold text-gray-500 uppercase sticky top-0 z-10 shadow-sm">
                       <tr>
                          <th className="px-6 py-4 w-32">Date</th>
                          <th className="px-6 py-4">Description</th>
                          <th className="px-6 py-4 text-right text-red-600 w-32">Bill (+)</th>
                          <th className="px-6 py-4 text-right text-emerald-600 w-32">Paid (-)</th>
                          <th className="px-6 py-4 text-right w-32 bg-gray-200">Balance</th>
                       </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                       {customerLedger.length > 0 ? (
                          customerLedger.map((row, idx) => (
                             <tr key={`${row.refId}-${idx}`} className="hover:bg-blue-50/10 transition-colors">
                                <td className="px-6 py-3 text-sm text-gray-600 whitespace-nowrap">
                                   {new Date(row.date).toLocaleDateString()}
                                   <span className="text-[10px] text-gray-400 block">{new Date(row.date).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</span>
                                </td>
                                <td className="px-6 py-3">
                                   <span className={`text-sm font-bold ${row.type === 'ORDER' ? 'text-gray-800' : 'text-emerald-700'}`}>
                                      {row.description}
                                   </span>
                                </td>
                                <td className="px-6 py-3 text-right text-sm font-medium text-red-600">
                                   {row.debit > 0 ? row.debit.toLocaleString() : '-'}
                                </td>
                                <td className="px-6 py-3 text-right text-sm font-medium text-emerald-600">
                                   {row.credit > 0 ? row.credit.toLocaleString() : '-'}
                                </td>
                                <td className="px-6 py-3 text-right text-sm font-bold text-gray-800 bg-gray-50/30">
                                   {row.balance.toLocaleString()}
                                </td>
                             </tr>
                          ))
                       ) : (
                          <tr>
                             <td colSpan={5} className="py-12 text-center text-text-muted">No transactions found.</td>
                          </tr>
                       )}
                    </tbody>
                 </table>
              </div>
           </div>
        </div>
      )}

    </div>
  );
};