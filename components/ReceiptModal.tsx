
import React, { useState } from 'react';
import { Order } from '../types';
import { CheckCircle, Download, Printer, TrendingUp, Eye, EyeOff, Plus, FileText } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Financial } from '../utils/math';

interface ReceiptModalProps {
  order: Order;
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({ order, onClose }) => {
  const [showProfit, setShowProfit] = useState(false);

  // Calculations
  const balance = order.total - order.amountPaid;
  const totalCost = order.items.reduce((sum, item) => Financial.add(sum, Financial.lineTotal(item.costPrice, item.qty)), 0);
  const totalProfit = Financial.sub(order.total, totalCost); // Note: This uses Sale Total (incl Tax) - Cost. 
  
  const formatMoney = (amount: number) => `PKR ${amount.toLocaleString()}`;

  const generatePDF = () => {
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
    let columns = ['Item', 'Qty', 'Price', 'Total'];
    if (showProfit) {
      columns = ['Item', 'Qty', 'Cost', 'Price', 'Profit', 'Total'];
    }

    // Table Rows
    const rows = order.items.map(item => {
      const lineTotal = Financial.lineTotal(item.price, item.qty);
      const lineCost = Financial.lineTotal(item.costPrice, item.qty);
      const lineProfit = lineTotal - lineCost;

      if (showProfit) {
        return [
          item.name,
          item.qty,
          item.costPrice.toLocaleString(),
          item.price.toLocaleString(),
          lineProfit.toLocaleString(),
          lineTotal.toLocaleString()
        ];
      }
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
      headStyles: { fillColor: showProfit ? [220, 38, 38] : [59, 130, 246] }, // Red header if internal view
      styles: { fontSize: 9 },
    });

    // Footer Calculations
    const finalY = (doc as any).lastAutoTable.finalY + 10;
    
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

    // Internal Profit Footer (Only if toggle is ON)
    if (showProfit) {
      currentY += 10;
      doc.setDrawColor(200, 200, 200);
      doc.line(14, currentY - 5, pageWidth - 14, currentY - 5);
      doc.setFontSize(11);
      doc.text('INTERNAL PROFIT ANALYSIS', 14, currentY);
      doc.text(`Net Profit: ${formatMoney(totalProfit)}`, pageWidth - 14, currentY, { align: 'right' });
    }

    doc.save(`Receipt_Order_${order.id}.pdf`);
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden animate-[scaleIn_0.2s_ease-out] flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="bg-emerald-600 p-6 text-white shrink-0 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div className="bg-white/20 p-2 rounded-full">
              <CheckCircle size={28} />
            </div>
            <div>
              <h2 className="text-xl font-bold">Transaction Successful</h2>
              <p className="text-emerald-100 text-sm">Order #{order.id} • {new Date(order.date).toLocaleDateString()}</p>
            </div>
          </div>
          <div className="text-right">
             <p className="text-emerald-100 text-xs uppercase font-bold">Total Bill</p>
             <p className="text-2xl font-bold">{formatMoney(order.total)}</p>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6">
          
          {/* Customer & Payment Info */}
          <div className="flex justify-between items-start mb-6 bg-gray-50 p-4 rounded-xl border border-gray-100">
             <div>
                <p className="text-xs text-text-muted uppercase font-bold">Customer</p>
                <p className="text-lg font-medium text-text-main">{order.customerName}</p>
             </div>
             <div className="text-right">
                <p className="text-xs text-text-muted uppercase font-bold">Payment Method</p>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-bold bg-blue-100 text-blue-800 capitalize mt-1">
                  {order.paymentMethod}
                </span>
             </div>
          </div>

          {/* Internal View Toggle */}
          <div className="flex justify-end mb-4">
             <button 
               onClick={() => setShowProfit(!showProfit)}
               className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                 showProfit 
                   ? 'bg-red-50 text-red-600 border-red-200' 
                   : 'bg-white text-gray-500 border-gray-200 hover:bg-gray-50'
               }`}
             >
                {showProfit ? <EyeOff size={14}/> : <Eye size={14}/>}
                {showProfit ? 'Hide Profit Analysis' : 'Show Profit Analysis'}
             </button>
          </div>

          {/* Items Table */}
          <div className="border border-border rounded-xl overflow-hidden mb-6">
            <table className="w-full text-left text-sm">
              <thead className={`text-xs font-bold uppercase text-white ${showProfit ? 'bg-gray-800' : 'bg-gray-500'}`}>
                <tr>
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3 text-center">Qty</th>
                  {showProfit && <th className="px-4 py-3 text-right text-orange-200">Cost</th>}
                  <th className="px-4 py-3 text-right">Price</th>
                  {showProfit && <th className="px-4 py-3 text-right text-emerald-300">Profit</th>}
                  <th className="px-4 py-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {order.items.map((item, idx) => {
                   const itemTotal = Financial.lineTotal(item.price, item.qty);
                   const itemProfit = itemTotal - Financial.lineTotal(item.costPrice, item.qty);
                   return (
                    <tr key={idx} className="hover:bg-gray-50">
                      <td className="px-4 py-3 font-medium text-text-main">{item.name}</td>
                      <td className="px-4 py-3 text-center text-text-muted">{item.qty}</td>
                      {showProfit && <td className="px-4 py-3 text-right text-text-muted">{item.costPrice.toLocaleString()}</td>}
                      <td className="px-4 py-3 text-right text-text-muted">{item.price.toLocaleString()}</td>
                      {showProfit && <td className="px-4 py-3 text-right font-bold text-emerald-600">+{itemProfit.toLocaleString()}</td>}
                      <td className="px-4 py-3 text-right font-bold text-text-main">{itemTotal.toLocaleString()}</td>
                    </tr>
                   );
                })}
              </tbody>
            </table>
          </div>

          {/* Summary Section */}
          <div className="flex flex-col items-end space-y-2 text-sm">
             <div className="flex justify-between w-full max-w-xs">
                <span className="text-text-muted">Subtotal</span>
                <span className="font-medium">{formatMoney(order.subtotal)}</span>
             </div>
             {order.discountAmount > 0 && (
               <div className="flex justify-between w-full max-w-xs text-emerald-600">
                  <span>Discount ({order.discountPercent}%)</span>
                  <span>-{formatMoney(order.discountAmount)}</span>
               </div>
             )}
             <div className="flex justify-between w-full max-w-xs pt-2 border-t border-gray-200">
                <span className="font-bold text-lg">Grand Total</span>
                <span className="font-bold text-lg text-primary">{formatMoney(order.total)}</span>
             </div>
             <div className="flex justify-between w-full max-w-xs text-text-muted">
                <span>Amount Paid</span>
                <span>{formatMoney(order.amountPaid)}</span>
             </div>
             {balance > 0 && (
                <div className="flex justify-between w-full max-w-xs text-red-600 bg-red-50 px-2 py-1 rounded">
                   <span className="font-bold">Balance Due</span>
                   <span className="font-bold">{formatMoney(balance)}</span>
                </div>
             )}
             
             {/* Profit Footer */}
             {showProfit && (
                <div className="w-full mt-4 pt-3 border-t-2 border-dashed border-gray-300">
                   <div className="flex justify-between items-center bg-gray-100 p-3 rounded-lg">
                      <span className="font-bold text-gray-700 flex items-center gap-2">
                        <TrendingUp size={16}/> Net Profit (Internal)
                      </span>
                      <span className="font-bold text-xl text-emerald-600">{formatMoney(totalProfit)}</span>
                   </div>
                </div>
             )}
          </div>

        </div>

        {/* Footer Actions */}
        <div className="p-6 bg-gray-50 border-t border-gray-200 flex gap-3 shrink-0">
           <button 
             onClick={generatePDF}
             className="flex-1 py-3.5 rounded-xl border border-gray-300 bg-white hover:bg-gray-100 text-text-main font-bold flex items-center justify-center gap-2 transition-colors"
           >
             <Printer size={20} />
             {showProfit ? 'Print Report (Internal)' : 'Print Receipt'}
           </button>
           
           <button 
             onClick={onClose}
             className="flex-1 py-3.5 rounded-xl bg-primary hover:bg-blue-600 text-white font-bold shadow-lg shadow-blue-200 flex items-center justify-center gap-2 transition-colors"
           >
             <Plus size={20} />
             New Sale
           </button>
        </div>

      </div>
    </div>
  );
};
