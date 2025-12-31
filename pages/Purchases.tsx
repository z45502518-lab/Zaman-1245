
import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useStore } from '../context/StoreContext';
import { CategoryIcon } from '../components/CategoryIcon';
import { Truck, Plus, Search, Calendar, DollarSign, Package, Trash2, X, Save, ArrowRight, TrendingUp, CheckCircle, Edit2, Wallet, Receipt } from 'lucide-react';
import { Purchase } from '../types';

export const Purchases = () => {
  const { state, dispatch } = useStore();
  
  // UI State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  
  // Group Invoice State
  const [editingInvoiceId, setEditingInvoiceId] = useState<string | null>(null);
  const [supplier, setSupplier] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().slice(0, 10));
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'jazzcash' | 'bank'>('jazzcash');
  
  const [tempItems, setTempItems] = useState<Array<{
      tempId: string;
      id?: string; // Existing ID if editing
      productId: string;
      productName: string;
      category: string;
      quantity: number;
      costPrice: number;
      taxAmount: number; // Fixed PKR Tax for the line
      salePrice: number;
      // Calculated Fields for Display
      totalCostValue: number; // (Qty * Cost) + Tax
      totalSaleValue: number; // (Qty * Sell)
      estUnitProfit: number; // Sell - Cost
  }>>([]);

  // Search State in Modal
  const [productSearch, setProductSearch] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const searchInputRef = useRef<HTMLInputElement>(null);
  
  // Focus Management for Table
  const [focusRowId, setFocusRowId] = useState<string | null>(null);
  const tableInputRefs = useRef<Record<string, Record<string, HTMLInputElement | null>>>({});

  // Stats Calculation (Historical)
  const stats = useMemo(() => {
    const totalExpense = state.purchases.reduce((sum, p) => sum + p.totalCost, 0);
    const currentMonth = new Date().getMonth();
    const thisMonthPurchases = state.purchases.filter(p => new Date(p.date).getMonth() === currentMonth);
    const monthExpense = thisMonthPurchases.reduce((sum, p) => sum + p.totalCost, 0);
    const totalItems = state.purchases.reduce((sum, p) => sum + p.quantity, 0);

    return { totalExpense, monthExpense, totalItems };
  }, [state.purchases]);

  // Invoice Group Totals
  const invoiceTotals = useMemo(() => {
      const grandTotalCost = tempItems.reduce((acc, item) => acc + item.totalCostValue, 0);
      const grandTotalSale = tempItems.reduce((acc, item) => acc + item.totalSaleValue, 0);
      // Profit for this invoice (Expected Revenue - Total Cost Paid)
      const grandTotalProfit = grandTotalSale - grandTotalCost; 
      
      return { grandTotalCost, grandTotalSale, grandTotalProfit };
  }, [tempItems]);

  // --- AUTO FOCUS LOGIC ---
  useEffect(() => {
    if (focusRowId && tableInputRefs.current[focusRowId]) {
        // Default focus to quantity when a new row is added
        tableInputRefs.current[focusRowId]['quantity']?.focus();
        tableInputRefs.current[focusRowId]['quantity']?.select();
        setFocusRowId(null);
    }
  }, [tempItems, focusRowId]);

  const openAddModal = () => {
    setEditingInvoiceId(null);
    setTempItems([]);
    setSupplier('');
    setInvoiceDate(new Date().toISOString().slice(0, 10));
    setPaymentMethod('jazzcash');
    setProductSearch('');
    setIsModalOpen(true);
    setTimeout(() => searchInputRef.current?.focus(), 100);
  };

  const handleProductSelect = (product: any) => {
      // Direct Add to Table
      const newItem = {
          tempId: Math.random().toString(36).substr(2, 9),
          productId: product.id,
          productName: product.name,
          category: product.category,
          quantity: 1,
          costPrice: product.costPrice,
          taxAmount: 0, // Default 0 fixed tax
          salePrice: product.price,
          // Initial Calculations
          totalCostValue: product.costPrice * 1, 
          totalSaleValue: product.price * 1,
          estUnitProfit: product.price - product.costPrice
      };

      setTempItems([...tempItems, newItem]);
      setProductSearch('');
      setSelectedIndex(-1);
      setFocusRowId(newItem.tempId); // Trigger auto-focus
  };

  const removeFromTempList = (id: string) => {
      setTempItems(tempItems.filter(i => i.tempId !== id));
  };

  const updateTempItem = (id: string, field: 'quantity' | 'costPrice' | 'taxAmount' | 'salePrice', value: number) => {
      setTempItems(prev => prev.map(item => {
          if (item.tempId === id) {
              const updates: any = { [field]: value };
              
              // Recalculate Totals based on new values or existing ones
              const qty = field === 'quantity' ? value : item.quantity;
              const cost = field === 'costPrice' ? value : item.costPrice;
              const tax = field === 'taxAmount' ? value : item.taxAmount;
              const sell = field === 'salePrice' ? value : item.salePrice;
              
              // Total Cost = (Cost * Qty) + Tax Amount
              updates.totalCostValue = (qty * cost) + tax;
              // Total Sale = Sell * Qty
              updates.totalSaleValue = qty * sell;
              // Unit Profit = Sell - Cost (Tax is usually separate or considered overhead, keeping simple per prompt)
              updates.estUnitProfit = sell - cost;

              return { ...item, ...updates };
          }
          return item;
      }));
  };

  // --- KEYBOARD NAVIGATION IN TABLE ---
  const handleTableKeyDown = (e: React.KeyboardEvent, tempId: string, field: string) => {
      if (e.key === 'Enter' || e.key === 'Tab') {
          e.preventDefault();
          if (field === 'quantity') tableInputRefs.current[tempId]['costPrice']?.focus();
          else if (field === 'costPrice') tableInputRefs.current[tempId]['taxAmount']?.focus();
          else if (field === 'taxAmount') tableInputRefs.current[tempId]['salePrice']?.focus();
          else if (field === 'salePrice') {
              // Cycle back to Search to add next item
              searchInputRef.current?.focus();
          }
      }
  };

  const handleSaveAll = () => {
    if (tempItems.length === 0) return;

    if (editingInvoiceId) {
        // UPDATE MODE
        const purchasePayload = tempItems.map(item => ({
            id: item.id, // Only present if updating existing item
            productId: item.productId,
            productName: item.productName,
            quantity: item.quantity,
            costPrice: item.costPrice,
            salePrice: item.salePrice,
            taxAmount: item.taxAmount,
            totalCost: item.totalCostValue
        }));

        dispatch({
            type: 'UPDATE_INVOICE',
            payload: {
                invoiceId: editingInvoiceId,
                items: purchasePayload,
                supplier,
                date: new Date(invoiceDate).toISOString(),
                paymentMethod
            }
        });
    } else {
        // ADD NEW MODE
        const purchasePayload = tempItems.map(item => ({
            productId: item.productId,
            quantity: item.quantity,
            costPrice: item.costPrice,
            totalCost: item.totalCostValue, // Includes Tax
            taxAmount: item.taxAmount,
            supplier,
            inputQuantity: item.quantity, 
            packSize: 1, 
            salePrice: item.salePrice,
            paymentMethod: paymentMethod,
            date: new Date(invoiceDate).toISOString() // Use selected date
        }));

        dispatch({ type: 'BATCH_ADD_PURCHASE', payload: purchasePayload });
        dispatch({ type: 'ADD_TOAST', payload: { message: `Invoice Saved. ${tempItems.length} items added.`, type: 'success' } });
    }
    
    setIsModalOpen(false);
  };

  const handleDeletePurchase = (purchaseId: string) => {
    if(window.confirm(`Delete this purchase record? Inventory will be reverted and amount refunded to wallet.`)) {
      dispatch({ type: 'DELETE_PURCHASE', payload: purchaseId });
      dispatch({ type: 'ADD_TOAST', payload: { message: 'Purchase reverted', type: 'info' } });
    }
  };

  // --- EDIT PURCHASE GROUP LOGIC ---
  const handleEditClick = (purchase: Purchase) => {
      // Find all purchases in the same invoice group
      const groupID = purchase.invoiceId || purchase.id; // Legacy support
      const groupItems = state.purchases.filter(p => (p.invoiceId === groupID) || (p.id === groupID));
      
      if (groupItems.length === 0) return;

      // Map to temp items for modal
      const mappedItems = groupItems.map(p => {
          const currentProduct = state.products.find(prod => prod.id === p.productId);
          return {
              tempId: Math.random().toString(36).substr(2, 9),
              id: p.id, // Keep ID for update
              productId: p.productId,
              productName: p.productName,
              category: currentProduct?.category || 'General',
              quantity: p.quantity,
              costPrice: p.costPrice,
              taxAmount: p.taxAmount || 0,
              salePrice: p.salePrice || (currentProduct?.price || 0),
              totalCostValue: p.totalCost,
              totalSaleValue: p.quantity * (p.salePrice || (currentProduct?.price || 0)),
              estUnitProfit: (p.salePrice || (currentProduct?.price || 0)) - p.costPrice
          };
      });

      setTempItems(mappedItems);
      setEditingInvoiceId(groupID);
      
      // Load Invoice Meta
      const meta = groupItems[0];
      setSupplier(meta.supplier || '');
      setInvoiceDate(new Date(meta.date).toISOString().slice(0, 10));
      setPaymentMethod(meta.paymentMethod as any || 'jazzcash');
      
      setProductSearch('');
      setIsModalOpen(true);
  };

  // --- FILTERING ---
  const filteredPurchases = state.purchases.filter(p => 
    p.productName.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (p.supplier && p.supplier.toLowerCase().includes(searchTerm.toLowerCase()))
  ).sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const filteredProducts = useMemo(() => {
    if (!productSearch) return [];
    return state.products.filter(p => {
      const matchesSearch = p.name.toLowerCase().includes(productSearch.toLowerCase());
      const isVisible = !state.preferences.hideUnpricedInPOS || (p.price > 0 && p.costPrice > 0);
      return matchesSearch && isVisible;
    });
  }, [state.products, productSearch, state.preferences.hideUnpricedInPOS]);

  const handleSearchKeyDown = (e: React.KeyboardEvent) => {
    if (!productSearch || filteredProducts.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex(prev => (prev < filteredProducts.length - 1 ? prev + 1 : prev));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex(prev => (prev > 0 ? prev - 1 : prev));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (selectedIndex >= 0 && filteredProducts[selectedIndex]) {
        handleProductSelect(filteredProducts[selectedIndex]);
      } else if (filteredProducts.length > 0) {
        handleProductSelect(filteredProducts[0]);
      }
    }
  };

  const formatMoney = (amount: number) => `PKR ${amount.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

  return (
    <div className="flex-1 h-screen overflow-y-auto bg-background p-8 tabular-nums">
      
      <div className="flex justify-between items-start mb-8">
        <div>
          <h2 className="text-2xl font-black text-text-main uppercase tracking-tighter flex items-center gap-3">
             Purchase Management
          </h2>
          <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mt-2">Log supplier bills and incoming stock</p>
        </div>
        <button 
          onClick={openAddModal}
          className="bg-primary hover:bg-blue-600 text-white px-8 py-3.5 rounded-2xl flex items-center gap-3 shadow-2xl shadow-blue-200 transition-all active:scale-95 font-black uppercase text-xs tracking-widest"
        >
          <Plus size={18} strokeWidth={3}/>
          New Purchase Invoice
        </button>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
        <div className="bg-surface p-6 rounded-[32px] border border-border shadow-sm flex items-center gap-5">
          <div className="p-4 bg-blue-50 text-primary rounded-2xl"><DollarSign size={28} /></div>
          <div><p className="text-[10px] font-black text-gray-300 uppercase tracking-widest">Procurement Cost</p><p className="text-2xl font-black text-text-main">{formatMoney(stats.totalExpense)}</p></div>
        </div>
        <div className="bg-surface p-6 rounded-[32px] border border-border shadow-sm flex items-center gap-5">
          <div className="p-4 bg-emerald-50 text-emerald-600 rounded-2xl"><TrendingUp size={28} /></div>
          <div><p className="text-[10px] font-black text-gray-300 uppercase tracking-widest">Added (Month)</p><p className="text-2xl font-black text-text-main">{formatMoney(stats.monthExpense)}</p></div>
        </div>
        <div className="bg-surface p-6 rounded-[32px] border border-border shadow-sm flex items-center gap-5">
          <div className="p-4 bg-purple-50 text-purple-600 rounded-2xl"><Package size={28} /></div>
          <div><p className="text-[10px] font-black text-gray-300 uppercase tracking-widest">Units Received</p><p className="text-2xl font-black text-text-main">{stats.totalItems.toLocaleString()}</p></div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-surface rounded-[40px] border border-border shadow-sm overflow-hidden flex flex-col min-h-[500px]">
        <div className="p-8 border-b border-border flex justify-between items-center bg-gray-50/20">
          <h3 className="font-black text-lg text-text-main uppercase tracking-tighter">Procurement History</h3>
          <div className="relative w-80">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-300" size={18} />
            <input type="text" placeholder="Search supplier or item..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="w-full pl-12 pr-4 py-3 bg-white border border-gray-100 rounded-2xl text-xs font-bold outline-none focus:ring-4 focus:ring-primary/5 shadow-sm" />
          </div>
        </div>

        <div className="flex-1 overflow-auto">
          <table className="w-full text-left">
            <thead className="bg-gray-50/50 border-b border-border text-[10px] font-black text-gray-400 uppercase tracking-widest sticky top-0 backdrop-blur-sm">
              <tr>
                <th className="px-8 py-5">Date / Item</th>
                <th className="px-8 py-5 text-center">Total Units</th>
                <th className="px-8 py-5 text-center">Paid Via</th>
                <th className="px-8 py-5 text-right">Cost Price</th>
                <th className="px-8 py-5 text-right">Bill Total</th>
                <th className="px-8 py-5 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredPurchases.map(p => (
                <tr key={p.id} className="hover:bg-blue-50/20 transition-colors group">
                  <td className="px-8 py-4">
                    <p className="font-black text-text-main text-sm">{p.productName}</p>
                    <div className="flex items-center gap-2 mt-1">
                        <Calendar size={12} className="text-gray-300"/>
                        <span className="text-[10px] font-bold text-gray-400 uppercase">{new Date(p.date).toLocaleDateString()}</span>
                        {p.supplier && <span className="text-[10px] text-gray-400 font-medium">| {p.supplier}</span>}
                    </div>
                  </td>
                  <td className="px-8 py-4 text-center">
                    <span className="inline-block bg-blue-50 text-blue-700 px-3 py-1 rounded-xl text-[10px] font-black border border-blue-100 uppercase tracking-tighter">
                      +{p.quantity.toLocaleString()} Units
                    </span>
                  </td>
                  <td className="px-8 py-4 text-center">
                    <span className={`inline-block px-2 py-1 rounded text-[10px] font-bold uppercase ${p.paymentMethod === 'jazzcash' ? 'bg-red-50 text-red-600' : 'bg-gray-100 text-gray-500'}`}>
                      {p.paymentMethod || 'jazzcash'}
                    </span>
                  </td>
                  <td className="px-8 py-4 text-right text-xs font-black text-gray-400">@{p.costPrice.toFixed(2)}</td>
                  <td className="px-8 py-4 text-right font-black text-text-main text-sm">{formatMoney(p.totalCost)}</td>
                  <td className="px-8 py-4 text-center">
                     <div className="flex items-center justify-center gap-2">
                        <button onClick={() => handleEditClick(p)} className="p-2 bg-gray-100 hover:bg-blue-100 text-gray-400 hover:text-blue-600 rounded-lg transition-colors">
                            <Edit2 size={16} />
                        </button>
                        <button onClick={() => handleDeletePurchase(p.id)} className="p-2 bg-gray-100 hover:bg-red-100 text-gray-400 hover:text-red-500 rounded-lg transition-colors">
                            <Trash2 size={16} />
                        </button>
                     </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* UNIFIED PURCHASE INVOICE MODAL (ADD & EDIT) */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-md flex items-center justify-center z-50 p-4 animate-[fadeIn_0.2s]">
           <div className="bg-white rounded-3xl w-full max-w-[1400px] h-[95vh] shadow-2xl flex flex-col overflow-hidden animate-[scaleIn_0.2s] border border-white/20">
              
              {/* HEADER: Invoice Config */}
              <div className="bg-gray-50 p-6 border-b border-gray-200 flex justify-between items-end shrink-0">
                 <div>
                    <h2 className="text-xl font-black text-gray-800 flex items-center gap-2">
                       <Receipt size={24} className="text-primary" /> {editingInvoiceId ? 'Edit Purchase Invoice' : 'New Purchase Invoice'}
                    </h2>
                    <p className="text-xs text-gray-500 mt-1 font-medium">{editingInvoiceId ? 'Modify existing records. Inventory and Ledger will sync.' : 'Create a grouped transaction for incoming stock.'}</p>
                 </div>
                 <div className="flex gap-4 items-end">
                    <div>
                        <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Manufacturer / Supplier</label>
                        <input 
                            type="text" 
                            placeholder="e.g. GSK, Abbott" 
                            value={supplier}
                            onChange={e => setSupplier(e.target.value)}
                            className="bg-white border border-gray-200 px-4 py-2.5 rounded-xl text-sm font-bold outline-none focus:border-primary w-64 shadow-sm"
                        />
                    </div>
                    <div>
                        <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Invoice Date</label>
                        <input 
                            type="date" 
                            value={invoiceDate}
                            onChange={e => setInvoiceDate(e.target.value)}
                            className="bg-white border border-gray-200 px-4 py-2.5 rounded-xl text-sm font-bold outline-none focus:border-primary shadow-sm"
                        />
                    </div>
                    <div>
                        <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Payment Source</label>
                        <select 
                            value={paymentMethod} 
                            onChange={e => setPaymentMethod(e.target.value as any)}
                            className="bg-white border border-gray-200 px-4 py-2.5 rounded-xl text-sm font-bold outline-none focus:border-primary uppercase shadow-sm cursor-pointer"
                        >
                            <option value="cash">Cash</option>
                            <option value="jazzcash">JazzCash</option>
                            <option value="bank">Bank</option>
                        </select>
                    </div>
                    <button onClick={() => setIsModalOpen(false)} className="p-3 bg-white hover:bg-gray-100 rounded-xl text-gray-500 border border-gray-200 shadow-sm transition-colors mb-[1px]">
                        <X size={20}/>
                    </button>
                 </div>
              </div>

              {/* BODY: Search & Table */}
              <div className="flex-1 flex flex-col overflow-hidden bg-white">
                 
                 {/* Search Bar Area */}
                 <div className="p-6 pb-2 border-b border-gray-100">
                    <div className="relative max-w-2xl mx-auto">
                        <Search size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400"/>
                        <input 
                            ref={searchInputRef}
                            type="text"
                            placeholder="Scan Barcode or Search Item to Add..."
                            value={productSearch}
                            onChange={e => { setProductSearch(e.target.value); setSelectedIndex(-1); }}
                            onKeyDown={handleSearchKeyDown}
                            className="w-full pl-12 pr-4 py-4 bg-gray-50 border border-gray-200 rounded-2xl outline-none focus:ring-4 focus:ring-primary/10 focus:border-primary font-bold text-lg shadow-inner transition-all"
                        />
                        {/* Dropdown */}
                        {productSearch && (
                            <div className="absolute top-full left-0 right-0 bg-white border border-gray-200 rounded-2xl shadow-xl mt-2 max-h-60 overflow-y-auto z-50">
                                {filteredProducts.map((p, i) => (
                                    <div 
                                        key={p.id}
                                        onClick={() => handleProductSelect(p)}
                                        className={`px-6 py-3 cursor-pointer border-b border-gray-50 flex justify-between items-center transition-colors ${selectedIndex === i ? 'bg-blue-50' : 'hover:bg-gray-50'}`}
                                    >
                                        <div>
                                            <p className="font-bold text-sm text-gray-800">{p.name}</p>
                                            <span className="text-[10px] text-gray-400 font-bold bg-gray-100 px-1.5 py-0.5 rounded uppercase">{p.category}</span>
                                        </div>
                                        <div className="flex gap-4 text-xs font-bold">
                                            <span className="text-orange-600 bg-orange-50 px-2 py-1 rounded">Current CP: {p.costPrice}</span>
                                            <span className="text-blue-600 bg-blue-50 px-2 py-1 rounded">Current SP: {p.price}</span>
                                        </div>
                                    </div>
                                ))}
                                {filteredProducts.length === 0 && <div className="p-4 text-center text-gray-400 text-sm">No items found</div>}
                            </div>
                        )}
                    </div>
                 </div>

                 {/* Items Table */}
                 <div className="flex-1 overflow-y-auto p-0 relative">
                    <table className="w-full text-left border-collapse">
                        <thead className="bg-white text-[10px] font-black text-gray-400 uppercase sticky top-0 z-10 shadow-sm">
                            <tr>
                                <th className="px-6 py-4 w-[20%]">Item Details</th>
                                <th className="px-2 py-4 text-center w-[8%] bg-blue-50/30">Total Units Purchased</th>
                                <th className="px-2 py-4 text-center w-[10%]">New Cost Price</th>
                                <th className="px-2 py-4 text-center w-[10%]">Sales Tax (PKR)</th>
                                <th className="px-2 py-4 text-center w-[10%]">New Selling Price</th>
                                <th className="px-2 py-4 text-center w-[10%] text-emerald-600">Est. Profit per Unit</th>
                                <th className="px-4 py-4 text-right w-[12%] bg-gray-50">Total Item Cost</th>
                                <th className="px-4 py-4 text-right w-[12%]">Total Sale Value</th>
                                <th className="px-4 py-4 text-center w-[5%]"></th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {tempItems.map((item, idx) => (
                                <tr key={item.tempId} className="hover:bg-blue-50/10 group">
                                    <td className="px-6 py-3 align-middle">
                                        <p className="font-bold text-sm text-gray-800 leading-tight">{item.productName}</p>
                                        <p className="text-[10px] text-gray-400 mt-0.5 font-medium uppercase tracking-wide">{item.category}</p>
                                    </td>
                                    
                                    {/* QUANTITY */}
                                    <td className="px-2 py-3 text-center align-middle bg-blue-50/30">
                                        <input 
                                            ref={(el) => {
                                                if (!tableInputRefs.current[item.tempId]) tableInputRefs.current[item.tempId] = {};
                                                tableInputRefs.current[item.tempId]['quantity'] = el;
                                            }}
                                            type="number"
                                            min="1"
                                            value={item.quantity}
                                            onChange={(e) => updateTempItem(item.tempId, 'quantity', Number(e.target.value))}
                                            onKeyDown={(e) => handleTableKeyDown(e, item.tempId, 'quantity')}
                                            onFocus={(e) => e.target.select()}
                                            className="w-full text-center bg-white border border-blue-200 text-blue-700 rounded-lg py-2 font-black text-lg focus:border-blue-500 outline-none focus:ring-2 focus:ring-blue-500/20"
                                        />
                                    </td>

                                    {/* COST */}
                                    <td className="px-2 py-3 text-center align-middle">
                                        <input 
                                            ref={(el) => { tableInputRefs.current[item.tempId]['costPrice'] = el; }}
                                            type="number"
                                            value={item.costPrice}
                                            onChange={(e) => updateTempItem(item.tempId, 'costPrice', Number(e.target.value))}
                                            onKeyDown={(e) => handleTableKeyDown(e, item.tempId, 'costPrice')}
                                            onFocus={(e) => e.target.select()}
                                            className="w-full text-center bg-white border border-gray-200 text-gray-700 rounded-lg py-1.5 font-bold focus:border-orange-500 outline-none focus:ring-2 focus:ring-orange-500/20 text-sm"
                                        />
                                    </td>

                                    {/* TAX (PKR FIXED) */}
                                    <td className="px-2 py-3 text-center align-middle">
                                        <div className="relative">
                                            <input 
                                                ref={(el) => { tableInputRefs.current[item.tempId]['taxAmount'] = el; }}
                                                type="number"
                                                value={item.taxAmount}
                                                onChange={(e) => updateTempItem(item.tempId, 'taxAmount', Number(e.target.value))}
                                                onKeyDown={(e) => handleTableKeyDown(e, item.tempId, 'taxAmount')}
                                                onFocus={(e) => e.target.select()}
                                                className="w-full text-center bg-white border border-gray-200 rounded-lg py-1.5 font-medium focus:border-red-500 outline-none focus:ring-2 focus:ring-red-500/20 text-sm text-red-600"
                                            />
                                        </div>
                                    </td>

                                    {/* SELL PRICE */}
                                    <td className="px-2 py-3 text-center align-middle">
                                        <input 
                                            ref={(el) => { tableInputRefs.current[item.tempId]['salePrice'] = el; }}
                                            type="number"
                                            value={item.salePrice}
                                            onChange={(e) => updateTempItem(item.tempId, 'salePrice', Number(e.target.value))}
                                            onKeyDown={(e) => handleTableKeyDown(e, item.tempId, 'salePrice')}
                                            onFocus={(e) => e.target.select()}
                                            className="w-full text-center bg-white border border-gray-200 text-blue-700 rounded-lg py-1.5 font-bold focus:border-blue-500 outline-none focus:ring-2 focus:ring-blue-500/20 text-sm"
                                        />
                                    </td>

                                    {/* EST. UNIT PROFIT */}
                                    <td className="px-2 py-3 text-center align-middle">
                                        <span className={`text-sm font-bold ${item.estUnitProfit > 0 ? 'text-emerald-600' : 'text-gray-400'}`}>
                                            {formatMoney(item.estUnitProfit)}
                                        </span>
                                    </td>

                                    {/* TOTAL COST (Calculated) */}
                                    <td className="px-4 py-3 text-right align-middle bg-gray-50">
                                        <span className="font-bold text-gray-700 text-sm block">{formatMoney(item.totalCostValue)}</span>
                                        {item.taxAmount > 0 && <span className="text-[9px] text-red-400 font-bold">+ Tax Inc.</span>}
                                    </td>

                                    {/* TOTAL SALE VALUE */}
                                    <td className="px-4 py-3 text-right align-middle">
                                        <span className="font-bold text-text-main text-sm">{formatMoney(item.totalSaleValue)}</span>
                                    </td>

                                    <td className="px-4 py-3 text-center align-middle">
                                        <button onClick={() => removeFromTempList(item.tempId)} className="text-gray-300 hover:text-red-500 transition-colors p-2 hover:bg-red-50 rounded-lg"><Trash2 size={18}/></button>
                                    </td>
                                </tr>
                            ))}
                            {tempItems.length === 0 && (
                                <tr>
                                    <td colSpan={9} className="py-32 text-center text-gray-300">
                                        <div className="flex flex-col items-center">
                                            <Package size={64} className="mb-4 opacity-10"/>
                                            <p className="font-medium text-lg text-gray-400">Invoice is empty</p>
                                            <p className="text-sm opacity-60">Search for products above to begin adding stock.</p>
                                        </div>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                 </div>

                 {/* FOOTER: Grand Totals */}
                 <div className="bg-gray-900 text-white p-6 shrink-0 flex justify-between items-center shadow-[0_-10px_40px_rgba(0,0,0,0.1)] z-20">
                    <div className="flex gap-12">
                        <div>
                            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Grand Total Cost</p>
                            <p className="text-2xl font-black text-white">{formatMoney(invoiceTotals.grandTotalCost)}</p>
                            <p className="text-xs text-red-300 font-medium mt-1">Deducted from JazzCash</p>
                        </div>
                        <div className="h-12 w-px bg-gray-700/50"></div>
                        <div>
                            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Grand Total Sale Value</p>
                            <p className="text-2xl font-black text-blue-300">{formatMoney(invoiceTotals.grandTotalSale)}</p>
                        </div>
                        <div className="h-12 w-px bg-gray-700/50"></div>
                        <div>
                            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Grand Total Profit</p>
                            <p className="text-2xl font-black text-emerald-400">{formatMoney(invoiceTotals.grandTotalProfit)}</p>
                        </div>
                    </div>
                    
                    <button 
                        onClick={handleSaveAll}
                        disabled={tempItems.length === 0}
                        className="bg-white text-gray-900 hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed font-black text-lg py-4 px-10 rounded-2xl flex items-center gap-3 transition-all shadow-xl active:scale-95"
                    >
                        <CheckCircle size={24} className="text-emerald-600" />
                        {editingInvoiceId ? 'Update Invoice' : 'Finalize & Save'}
                    </button>
                 </div>
              </div>

           </div>
        </div>
      )}

    </div>
  );
};
