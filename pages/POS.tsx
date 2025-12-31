
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useStore } from '../context/StoreContext';
import { CategoryIcon } from '../components/CategoryIcon';
import { Search, X, CornerDownLeft, ArrowUp, ArrowDown, TrendingUp, AlertCircle, Trash2, Box, Package, CreditCard, Printer, DollarSign, CheckCircle, User, UserPlus, Percent } from 'lucide-react';
import { Product, PaymentMethod, Order } from '../types';
import { Financial } from '../utils/math';
import { ReceiptModal } from '../components/ReceiptModal';

export const POS = () => {
  const { state, dispatch } = useStore();
  
  // Search State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const searchInputRef = useRef<HTMLInputElement>(null);
  
  // Focus Management
  const [focusItemId, setFocusItemId] = useState<string | null>(null);
  const qtyInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // Checkout / Payment State
  const [isCheckoutModalOpen, setIsCheckoutModalOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [amountPaid, setAmountPaid] = useState<string>('');
  
  // Customer Selection State
  const [customerName, setCustomerName] = useState('');
  const [showCustomerSuggestions, setShowCustomerSuggestions] = useState(false);
  const [orderNotes, setOrderNotes] = useState('');
  
  // Global Discount State
  const [discountInput, setDiscountInput] = useState<string>('');
  const [discountType, setDiscountType] = useState<'percent' | 'flat'>('percent');

  // Receipt Modal State
  const [completedOrder, setCompletedOrder] = useState<Order | null>(null);
  const [prevOrderCount, setPrevOrderCount] = useState(state.orders.length);

  // Watch for new orders to trigger receipt modal
  useEffect(() => {
    if (state.orders.length > prevOrderCount) {
      setCompletedOrder(state.orders[0]);
    }
    setPrevOrderCount(state.orders.length);
  }, [state.orders, prevOrderCount]);

  // Handle auto-focus on quantity field
  useEffect(() => {
    if (focusItemId && qtyInputRefs.current[focusItemId]) {
      qtyInputRefs.current[focusItemId]?.focus();
      qtyInputRefs.current[focusItemId]?.select();
      setFocusItemId(null); 
    }
  }, [state.cart, focusItemId]);

  const handleNewSale = () => {
      setCompletedOrder(null);
      dispatch({ type: 'CLEAR_CART' });
      // Reset discount
      setDiscountInput('');
      setDiscountType('percent');
      dispatch({ type: 'SET_DISCOUNT', payload: 0 });
      // Focus search
      setTimeout(() => searchInputRef.current?.focus(), 100);
  };

  // --- SEARCH LOGIC ---
  const searchSuggestions = useMemo(() => {
    if (!searchQuery) return [];
    return state.products.filter(p => {
        const matchesName = p.name.toLowerCase().includes(searchQuery.toLowerCase());
        const available = p.stock - (state.cart.find(c => c.id === p.id)?.qty || 0);
        // Effective filter: hide if out of stock setting is ON and stock <= 0
        const matchesStock = !state.preferences.hideOutOfStockInPOS || available > 0;
        const matchesPrice = !state.preferences.hideUnpricedInPOS || (p.price > 0 && p.costPrice > 0);
        return matchesName && matchesStock && matchesPrice;
      })
      .slice(0, 10);
  }, [state.products, searchQuery, state.preferences, state.cart]);

  const handleSearchKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex(prev => (prev < searchSuggestions.length - 1 ? prev + 1 : prev));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex(prev => (prev > 0 ? prev - 1 : prev));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (selectedIndex >= 0 && searchSuggestions[selectedIndex]) {
        addToCart(searchSuggestions[selectedIndex]);
      } else if (searchSuggestions.length > 0) {
        addToCart(searchSuggestions[0]); // Auto-select first if none selected
      }
    } else if (e.key === 'Escape') {
      setSearchQuery('');
      setSelectedIndex(-1);
    }
  };

  // Auto-Focus Logic: Focuses Quantity field after adding
  const addToCart = (product: Product) => {
    // Check stock
    const cartItem = state.cart.find(c => c.id === product.id);
    const currentQty = cartItem ? cartItem.qty : 0;
    
    if (!state.preferences.allowNegativeStock && product.stock <= currentQty) {
       dispatch({ type: 'ADD_TOAST', payload: { message: 'Out of Stock', type: 'error' } });
       return;
    }

    dispatch({ type: 'ADD_TO_CART_WITH_QTY', payload: { product, qty: 1 } });
    setSearchQuery('');
    setSelectedIndex(-1);
    setFocusItemId(product.id);
  };

  // --- CART CALCULATIONS ---
  const cartStats = useMemo(() => {
    let subtotal = 0;
    let totalCost = 0;
    let totalItemTax = 0;
    
    state.cart.forEach(item => {
        const multiplier = item.saleType === 'pack' ? (item.packSize || 1) : 1;
        const activePrice = item.manualPrice !== undefined ? item.manualPrice : (item.price * multiplier);
        // Use manual cost if edited, else base cost * multiplier
        const activeCost = item.manualCost !== undefined ? item.manualCost : (item.costPrice * multiplier);

        const lineVal = (activePrice * item.qty) - (item.itemDiscount || 0);
        subtotal = Financial.add(subtotal, lineVal);
        
        const lineCost = activeCost * item.qty;
        totalCost = Financial.add(totalCost, lineCost);

        // Tax Calc
        let taxAmt = 0;
        if (item.itemTax && item.itemTax > 0) {
           if (item.itemTaxType === 'flat') {
              taxAmt = item.itemTax * item.qty;
           } else {
              taxAmt = (lineVal * item.itemTax) / 100;
           }
        }
        totalItemTax = Financial.add(totalItemTax, taxAmt);
    });

    const globalDiscountAmount = Financial.percent(subtotal, state.cartDiscount);
    const afterDiscount = Financial.sub(subtotal, globalDiscountAmount);
    // Global Tax (Legacy) + Item Tax
    const globalTax = Financial.percent(afterDiscount, state.taxRate || 0);
    const totalTax = Financial.add(globalTax, totalItemTax);
    
    const total = Financial.add(afterDiscount, totalTax);
    
    // Profit = (Revenue - Discount) - Cost. Tax is not profit.
    const profit = Financial.sub(afterDiscount, totalCost);

    return { subtotal, globalDiscountAmount, total, profit, totalItemTax };
  }, [state.cart, state.cartDiscount, state.taxRate]);

  // --- CUSTOMER LOGIC ---
  const existingCustomers = useMemo(() => {
    const names = new Set<string>();
    state.orders.forEach(o => {
        if(o.customerName && o.customerName !== 'Walk-in Customer') names.add(o.customerName);
    });
    return Array.from(names).sort();
  }, [state.orders]);

  const filteredCustomerSuggestions = existingCustomers.filter(name => 
      name.toLowerCase().includes(customerName.toLowerCase())
  );

  // --- HANDLERS ---
  const handleDiscountChange = (val: string) => {
      setDiscountInput(val);
      const numVal = parseFloat(val) || 0;
      
      if (discountType === 'percent') {
          dispatch({ type: 'SET_DISCOUNT', payload: numVal });
      } else {
          // Flat amount to percent conversion
          const percent = cartStats.subtotal > 0 ? (numVal / cartStats.subtotal) * 100 : 0;
          dispatch({ type: 'SET_DISCOUNT', payload: percent });
      }
  };

  const toggleDiscountType = () => {
      const newType = discountType === 'percent' ? 'flat' : 'percent';
      setDiscountType(newType);
      if (newType === 'flat') {
          const flat = (state.cartDiscount / 100) * cartStats.subtotal;
          setDiscountInput(Math.round(flat).toString());
      } else {
          setDiscountInput(state.cartDiscount.toFixed(2));
      }
  };

  const updateSaleType = (id: string, type: 'unit' | 'pack', product: Product) => {
      const packSize = product.packSize || 1;
      const newPrice = type === 'pack' ? product.price * packSize : product.price;
      const newCost = type === 'pack' ? product.costPrice * packSize : product.costPrice;
      
      dispatch({ 
          type: 'UPDATE_CART_ITEM_META', 
          payload: { 
              id, 
              updates: { 
                  saleType: type, 
                  manualPrice: newPrice,
                  manualCost: newCost
              } 
          } 
      });
  };

  const toggleItemTaxType = (id: string, currentType: 'percent' | 'flat' | undefined) => {
      const newType = currentType === 'flat' ? 'percent' : 'flat';
      dispatch({ type: 'UPDATE_CART_ITEM_META', payload: { id, updates: { itemTaxType: newType } } });
  };

  const formatMoney = (val: number) => `PKR ${val.toLocaleString()}`;

  const initiateCheckout = () => {
    if (state.cart.length === 0) return;
    setAmountPaid(cartStats.total.toString());
    setPaymentMethod('cash');
    setOrderNotes('');
    setCustomerName('');
    setIsCheckoutModalOpen(true);
  };

  const finalizeCheckout = () => {
    const paid = Number(amountPaid) || 0;
    const finalCustomerName = customerName.trim() || 'Walk-in Customer';
    
    dispatch({ 
        type: 'CHECKOUT', 
        payload: { 
            paymentMethod, 
            amountPaid: paid, 
            notes: orderNotes,
            customerName: finalCustomerName
        } 
    });
    setIsCheckoutModalOpen(false);
  };

  return (
    <div className="flex flex-col h-screen bg-background font-sans text-text-main">
      
      {/* 1. HERO SEARCH BAR */}
      <div className="bg-white border-b border-border shadow-sm sticky top-0 z-30 p-4">
         <div className="max-w-4xl mx-auto relative">
            <div className="relative">
                <Search className="absolute left-6 top-1/2 -translate-y-1/2 text-gray-400" size={24} />
                <input 
                    ref={searchInputRef}
                    type="text" 
                    placeholder="Scan barcode or search medicine..." 
                    value={searchQuery}
                    onChange={(e) => { setSearchQuery(e.target.value); setSelectedIndex(-1); }}
                    onKeyDown={handleSearchKeyDown}
                    className="w-full pl-16 pr-4 py-4 bg-gray-50 border border-gray-200 rounded-2xl text-xl font-medium focus:outline-none focus:ring-4 focus:ring-primary/20 focus:border-primary focus:bg-white transition-all shadow-inner"
                    autoFocus
                />
                {searchQuery && (
                    <button onClick={() => setSearchQuery('')} className="absolute right-4 top-1/2 -translate-y-1/2 p-2 hover:bg-gray-200 rounded-full text-gray-500">
                        <X size={20} />
                    </button>
                )}
            </div>

            {/* Dropdown Results */}
            {searchQuery && (
                <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-2xl shadow-2xl border border-border overflow-hidden z-40 max-h-[60vh] overflow-y-auto">
                    {searchSuggestions.length > 0 ? (
                        <ul>
                            {searchSuggestions.map((product, idx) => {
                                const inCart = state.cart.find(c => c.id === product.id)?.qty || 0;
                                const available = product.stock - inCart;
                                const isAvailable = available > 0;
                                
                                return (
                                <li 
                                    key={product.id}
                                    onClick={() => addToCart(product)}
                                    className={`px-6 py-4 cursor-pointer border-b border-gray-50 flex justify-between items-center transition-colors ${selectedIndex === idx ? 'bg-blue-50' : 'hover:bg-gray-50'}`}
                                >
                                    <div className="flex items-center gap-4">
                                        <div className={`w-10 h-10 rounded-lg flex items-center justify-center border ${isAvailable ? 'bg-emerald-50 border-emerald-100 text-emerald-600' : 'bg-gray-100 border-gray-200 text-gray-400'}`}>
                                            <CategoryIcon category={product.category} size={20} />
                                        </div>
                                        <div>
                                            <p className={`font-bold text-lg ${isAvailable ? 'text-text-main' : 'text-gray-400'}`}>{product.name}</p>
                                            <p className="text-xs text-text-muted">{product.category}</p>
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <p className="font-bold text-lg">PKR {product.price}</p>
                                        <p className={`text-xs font-bold ${isAvailable ? 'text-emerald-600' : 'text-red-400'}`}>
                                            {isAvailable ? `${available} In Stock` : 'Out of Stock'}
                                        </p>
                                    </div>
                                </li>
                            )})}
                        </ul>
                    ) : (
                        <div className="p-8 text-center text-text-muted">No items found.</div>
                    )}
                </div>
            )}
         </div>
      </div>

      {/* 2. FULL SCREEN CART TABLE */}
      <div className="flex-1 overflow-auto bg-gray-50/50 p-6">
         <div className="bg-white rounded-2xl border border-border shadow-sm overflow-hidden min-h-full flex flex-col">
            <table className="w-full text-left border-collapse">
               <thead className="bg-gray-100 text-xs font-bold text-gray-500 uppercase">
                  <tr>
                     <th className="px-6 py-4 w-[22%]">Medicine Name</th>
                     <th className="px-4 py-4 w-[8%] text-center">Type</th>
                     <th className="px-4 py-4 w-[10%] text-center">Qty</th>
                     <th className="px-4 py-4 w-[10%] text-right bg-orange-50/50 text-orange-800">Cost</th>
                     <th className="px-4 py-4 w-[10%] text-right bg-blue-50/50 text-blue-800">Price</th>
                     <th className="px-4 py-4 w-[8%] text-right">Disc</th>
                     <th className="px-4 py-4 w-[10%] text-right">Tax</th>
                     <th className="px-4 py-4 w-[10%] text-right text-emerald-600">Profit</th>
                     <th className="px-4 py-4 w-[10%] text-right">Total</th>
                     <th className="px-4 py-4 w-[5%] text-center"></th>
                  </tr>
               </thead>
               <tbody className="divide-y divide-gray-100">
                  {state.cart.length === 0 ? (
                      <tr>
                          <td colSpan={10} className="py-32 text-center text-gray-400">
                              <div className="flex flex-col items-center gap-4">
                                  <div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center">
                                      <Package size={40} className="opacity-20" />
                                  </div>
                                  <p className="text-lg font-medium">Cart is empty</p>
                                  <p className="text-sm">Search above to add items</p>
                              </div>
                          </td>
                      </tr>
                  ) : (
                      state.cart.map(item => {
                          const multiplier = item.saleType === 'pack' ? (item.packSize || 1) : 1;
                          const activeCost = item.manualCost !== undefined ? item.manualCost : (item.costPrice * multiplier);
                          const activePrice = item.manualPrice !== undefined ? item.manualPrice : (item.price * multiplier);
                          
                          const lineVal = (activePrice * item.qty) - (item.itemDiscount || 0);
                          
                          // Tax Calc
                          let taxAmt = 0;
                          if (item.itemTax && item.itemTax > 0) {
                             if (item.itemTaxType === 'flat') {
                                taxAmt = item.itemTax * item.qty;
                             } else {
                                taxAmt = (lineVal * item.itemTax) / 100;
                             }
                          }

                          const lineTotal = lineVal + taxAmt;
                          // Profit excludes Tax
                          const lineProfit = lineVal - (activeCost * item.qty);

                          return (
                              <tr key={item.id} className="hover:bg-blue-50/30 transition-colors group">
                                  <td className="px-6 py-4 align-top">
                                      <p className="font-black text-text-main text-sm text-lg leading-tight">{item.name}</p>
                                      <span className="text-[10px] text-gray-400 font-medium bg-gray-100 px-1.5 py-0.5 rounded mt-1.5 inline-block">
                                          {item.category}
                                      </span>
                                  </td>
                                  <td className="px-4 py-4 align-top">
                                      <div className="flex flex-col gap-1 items-center">
                                          <button 
                                            onClick={() => updateSaleType(item.id, 'unit', item)}
                                            className={`px-2 py-1 rounded text-[10px] font-bold w-full text-center transition-all ${item.saleType === 'unit' ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-400'}`}
                                          >
                                              Unit
                                          </button>
                                          {item.allowPackSale && item.packSize && item.packSize > 1 && (
                                              <button 
                                                onClick={() => updateSaleType(item.id, 'pack', item)}
                                                className={`px-2 py-1 rounded text-[10px] font-bold w-full text-center transition-all ${item.saleType === 'pack' ? 'bg-purple-100 text-purple-700' : 'bg-gray-100 text-gray-400'}`}
                                              >
                                                  Box
                                              </button>
                                          )}
                                      </div>
                                  </td>
                                  <td className="px-4 py-4 text-center align-top">
                                      <div className="flex items-center justify-center gap-1">
                                          <input 
                                            ref={(el) => (qtyInputRefs.current[item.id] = el)}
                                            type="number"
                                            value={item.qty}
                                            onChange={(e) => dispatch({ type: 'UPDATE_CART_QTY', payload: { id: item.id, qty: Math.max(1, parseInt(e.target.value) || 1) } })}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    searchInputRef.current?.focus();
                                                }
                                            }}
                                            className="w-14 text-center font-bold text-lg outline-none bg-gray-50 border border-gray-200 rounded-lg py-1 focus:border-primary focus:ring-2 focus:ring-primary/10"
                                          />
                                      </div>
                                  </td>
                                  {/* Editable Cost Column */}
                                  <td className="px-4 py-4 text-right bg-orange-50/20 align-top">
                                      <input 
                                        type="number"
                                        value={activeCost}
                                        onChange={(e) => dispatch({ type: 'UPDATE_CART_ITEM_META', payload: { id: item.id, updates: { manualCost: parseFloat(e.target.value) || 0 } } })}
                                        className="w-full text-right font-medium text-orange-800 bg-transparent border-b border-dashed border-orange-200 focus:border-orange-500 outline-none transition-all"
                                      />
                                  </td>
                                  {/* Editable Selling Price Column */}
                                  <td className="px-4 py-4 text-right bg-blue-50/20 align-top">
                                      <input 
                                        type="number"
                                        value={activePrice}
                                        onChange={(e) => dispatch({ type: 'UPDATE_CART_ITEM_META', payload: { id: item.id, updates: { manualPrice: parseFloat(e.target.value) || 0 } } })}
                                        className="w-full text-right font-bold text-blue-900 bg-transparent border-b border-dashed border-blue-200 focus:border-blue-500 outline-none transition-all"
                                      />
                                  </td>
                                  <td className="px-4 py-4 text-right align-top">
                                      <input 
                                        type="number"
                                        placeholder="0"
                                        value={item.itemDiscount || ''}
                                        onChange={(e) => dispatch({ type: 'UPDATE_CART_ITEM_META', payload: { id: item.id, updates: { itemDiscount: parseFloat(e.target.value) || 0 } } })}
                                        className="w-full text-right font-medium text-red-500 bg-transparent border-b border-dashed border-gray-300 focus:border-red-500 outline-none placeholder-gray-300"
                                      />
                                  </td>
                                  {/* Sales Tax Column */}
                                  <td className="px-4 py-4 text-right align-top">
                                      <div className="flex flex-col items-end gap-1">
                                          <div className="flex items-center justify-end gap-1">
                                              <input 
                                                type="number"
                                                placeholder="0"
                                                value={item.itemTax || ''}
                                                onChange={(e) => dispatch({ type: 'UPDATE_CART_ITEM_META', payload: { id: item.id, updates: { itemTax: parseFloat(e.target.value) || 0 } } })}
                                                className="w-12 text-right font-medium text-gray-700 bg-transparent border-b border-dashed border-gray-300 focus:border-gray-500 outline-none placeholder-gray-300 text-xs"
                                              />
                                              <button 
                                                onClick={() => toggleItemTaxType(item.id, item.itemTaxType)}
                                                className="text-[10px] font-bold text-gray-400 hover:text-primary uppercase"
                                              >
                                                  {item.itemTaxType === 'flat' ? 'PKR' : '%'}
                                              </button>
                                          </div>
                                          {taxAmt > 0 && (
                                              <span className="text-[10px] text-gray-400">+{formatMoney(taxAmt)}</span>
                                          )}
                                      </div>
                                  </td>
                                  <td className="px-4 py-4 text-right font-bold text-emerald-600 text-sm align-top">
                                      {formatMoney(lineProfit)}
                                  </td>
                                  <td className="px-4 py-4 text-right font-black text-text-main text-base align-top">
                                      {formatMoney(lineTotal)}
                                  </td>
                                  <td className="px-4 py-4 text-center align-top">
                                      <button 
                                        onClick={() => dispatch({ type: 'REMOVE_FROM_CART', payload: item.id })}
                                        className="p-2 text-gray-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                                      >
                                          <Trash2 size={18} />
                                      </button>
                                  </td>
                              </tr>
                          );
                      })
                  )}
               </tbody>
            </table>
         </div>
      </div>

      {/* 3. SUMMARY FOOTER */}
      <div className="bg-white border-t border-border shadow-[0_-4px_20px_rgba(0,0,0,0.05)] p-6 z-30">
         <div className="flex gap-8 items-end max-w-[1920px] mx-auto">
            
            {/* Profit Stat */}
            <div className="flex-1 bg-emerald-50 rounded-2xl p-4 border border-emerald-100 flex items-center justify-between">
                <div>
                    <p className="text-xs font-bold text-emerald-800 uppercase tracking-wider mb-1">Total Bill Profit (Excl. Tax)</p>
                    <p className="text-3xl font-black text-emerald-600">{formatMoney(cartStats.profit)}</p>
                </div>
                <div className="bg-emerald-100 p-3 rounded-full text-emerald-700">
                    <TrendingUp size={24} />
                </div>
            </div>

            {/* Tax Info */}
            <div className="w-48 bg-gray-50 rounded-2xl p-4 border border-gray-100">
                <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Total Sales Tax</p>
                <p className="text-xl font-bold text-gray-700">{formatMoney(cartStats.totalItemTax)}</p>
            </div>

            {/* Global Discount */}
            <div className="flex-1 bg-gray-50 rounded-2xl p-4 border border-gray-100">
                <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Global Bill Discount</p>
                <div className="flex gap-2">
                    <div className="relative flex-1">
                        <input 
                            type="number"
                            min="0"
                            placeholder="0"
                            value={discountInput}
                            onChange={(e) => handleDiscountChange(e.target.value)}
                            className="w-full pl-4 pr-12 py-3 rounded-xl border border-gray-200 font-bold text-lg focus:border-primary outline-none"
                        />
                        <button 
                            onClick={toggleDiscountType}
                            className="absolute right-2 top-1/2 -translate-y-1/2 px-3 py-1 bg-gray-200 hover:bg-gray-300 rounded-lg text-xs font-bold text-gray-600 transition-colors uppercase w-16 text-center"
                        >
                            {discountType === 'percent' ? '%' : 'PKR'}
                        </button>
                    </div>
                </div>
            </div>

            {/* Grand Total & Actions */}
            <div className="flex-[2] flex gap-6 items-center pl-6 border-l border-gray-100">
                <div className="text-right">
                    <p className="text-sm font-bold text-gray-400 uppercase tracking-widest mb-1">Grand Total</p>
                    <p className="text-5xl font-black text-primary leading-none">{formatMoney(cartStats.total)}</p>
                </div>
                
                <button 
                    onClick={initiateCheckout}
                    disabled={state.cart.length === 0}
                    className="h-16 px-10 bg-primary hover:bg-blue-600 disabled:bg-gray-300 disabled:cursor-not-allowed text-white rounded-2xl font-black text-xl flex items-center gap-3 shadow-xl shadow-blue-200 transition-all active:scale-95 ml-auto uppercase tracking-wide"
                >
                    <CreditCard size={28} /> Checkout
                </button>
            </div>

         </div>
      </div>

      {/* CHECKOUT MODAL */}
      {isCheckoutModalOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-md z-[60] flex items-center justify-center p-4 animate-[fadeIn_0.2s]">
          <div className="bg-white rounded-[48px] shadow-2xl w-full max-w-lg overflow-hidden animate-[scaleIn_0.2s_ease-out] border border-white/20">
             <div className="bg-primary p-8 text-white text-center">
                <p className="text-[10px] font-black uppercase tracking-[0.3em] opacity-60 mb-2">Payable Amount</p>
                <h3 className="text-5xl font-black tabular-nums">{formatMoney(cartStats.total)}</h3>
             </div>
             <div className="p-8 space-y-6">
                <div>
                   <label className="block text-[10px] font-black text-gray-400 uppercase tracking-[0.2em] mb-4 text-center">Payment Method</label>
                   <div className="grid grid-cols-2 gap-3">
                      {[
                        { id: 'cash', label: 'Cash' },
                        { id: 'jazzcash', label: 'JazzCash' },
                        { id: 'bank', label: 'Transfer' },
                        { id: 'credit', label: 'Udhaar' },
                      ].map((method) => (
                        <button key={method.id} onClick={() => { setPaymentMethod(method.id as any); setAmountPaid(method.id === 'credit' ? '0' : cartStats.total.toString()); }} className={`p-4 rounded-xl border-2 font-bold text-sm transition-all ${paymentMethod === method.id ? 'bg-primary border-primary text-white' : 'bg-gray-50 border-gray-100 text-gray-500 hover:bg-gray-100'}`}>
                           {method.label}
                        </button>
                      ))}
                   </div>
                </div>
                
                {paymentMethod !== 'credit' && (
                   <div>
                     <label className="block text-xs font-black text-gray-400 uppercase tracking-widest mb-2 text-center">Amount Tendered</label>
                     <input 
                         type="number" 
                         value={amountPaid} 
                         onChange={e => setAmountPaid(e.target.value)} 
                         onFocus={e => e.target.select()}
                         className="w-full py-4 text-4xl font-black text-center bg-gray-50 border-2 border-gray-100 rounded-2xl focus:border-primary outline-none text-primary tabular-nums" 
                         placeholder="0"
                       />
                   </div>
                )}

                <div className="space-y-4">
                   {/* Customer Selection */}
                   <div className="relative">
                      <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Customer</label>
                      <div className="relative">
                        <User className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                        <input 
                            type="text" 
                            value={customerName} 
                            onChange={e => { setCustomerName(e.target.value); setShowCustomerSuggestions(true); }} 
                            onFocus={() => setShowCustomerSuggestions(true)}
                            onBlur={() => setTimeout(() => setShowCustomerSuggestions(false), 200)}
                            placeholder="Walk-in Customer" 
                            className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium focus:border-primary outline-none" 
                        />
                        {/* Dropdown */}
                        {showCustomerSuggestions && customerName && (
                            <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-gray-200 rounded-xl shadow-lg z-50 max-h-40 overflow-y-auto">
                                {filteredCustomerSuggestions.map((name, i) => (
                                    <div 
                                        key={i} 
                                        className="px-4 py-2 hover:bg-blue-50 cursor-pointer text-sm"
                                        onMouseDown={() => setCustomerName(name)}
                                    >
                                        {name}
                                    </div>
                                ))}
                                {filteredCustomerSuggestions.length === 0 && (
                                    <div className="px-4 py-2 text-xs text-gray-400 italic">
                                        New customer will be created
                                    </div>
                                )}
                            </div>
                        )}
                        {!existingCustomers.includes(customerName) && customerName.length > 0 && (
                            <div className="absolute right-2 top-1/2 -translate-y-1/2 bg-green-100 text-green-700 p-1.5 rounded-full" title="New Customer">
                                <UserPlus size={14} />
                            </div>
                        )}
                      </div>
                   </div>

                   <input type="text" value={orderNotes} onChange={e => setOrderNotes(e.target.value)} placeholder="Sale Notes (Optional)" className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium focus:border-primary outline-none" />
                   
                   <div className="flex gap-3 pt-2">
                       <button onClick={() => setIsCheckoutModalOpen(false)} className="flex-1 py-4 font-bold text-gray-500 hover:bg-gray-50 rounded-xl transition-colors">Cancel</button>
                       <button onClick={finalizeCheckout} className="flex-[2] bg-emerald-500 hover:bg-emerald-600 text-white font-black py-4 rounded-xl shadow-lg shadow-emerald-200 transition-all flex items-center justify-center gap-2">
                          <CheckCircle size={20} /> CONFIRM SALE
                       </button>
                   </div>
                </div>
             </div>
          </div>
        </div>
      )}

      {/* RECEIPT MODAL */}
      {completedOrder && <ReceiptModal order={completedOrder} onClose={handleNewSale} />}

    </div>
  );
};
