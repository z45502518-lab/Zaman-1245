
import React, { useMemo, useState, useEffect, useRef } from 'react';
import { useStore } from '../context/StoreContext';
import { Trash2, Minus, Plus, CreditCard, ShoppingCart, TrendingUp, DollarSign, Calculator, Package, Box } from 'lucide-react';
import { CategoryIcon } from './CategoryIcon';
import { Financial } from '../utils/math';
import { PaymentMethod, Order } from '../types';
import { ReceiptModal } from './ReceiptModal';

export const Cart = () => {
  const { state, dispatch } = useStore();
  const [isCheckoutModalOpen, setIsCheckoutModalOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [amountPaid, setAmountPaid] = useState<string>('');
  const [orderNotes, setOrderNotes] = useState('');
  const [completedOrder, setCompletedOrder] = useState<Order | null>(null);
  const [prevOrderCount, setPrevOrderCount] = useState(state.orders.length);
  
  const amountPaidInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (state.orders.length > prevOrderCount) {
      setCompletedOrder(state.orders[0]);
    }
    setPrevOrderCount(state.orders.length);
  }, [state.orders, prevOrderCount]);

  const handleNewSale = () => {
      setCompletedOrder(null);
      dispatch({ type: 'CLEAR_CART' });
      dispatch({ type: 'NAVIGATE', payload: 'pos' }); // Optionally reset tab logic in parent if needed
  };

  // --- STATS CALCULATION ---
  const cartStats = useMemo(() => {
    let subtotal = 0;
    let totalCost = 0;
    let totalItemDiscounts = 0;

    state.cart.forEach(item => {
        const multiplier = 1; 
        const activePrice = item.manualPrice !== undefined ? item.manualPrice : (item.price * multiplier);
        const itemTotal = (activePrice * item.qty);
        const itemDisc = item.itemDiscount || 0;
        
        subtotal = Financial.add(subtotal, itemTotal - itemDisc);
        totalCost = Financial.add(totalCost, item.costPrice * multiplier * item.qty);
        totalItemDiscounts = Financial.add(totalItemDiscounts, itemDisc);
    });

    const globalDiscountAmount = Financial.percent(subtotal, state.cartDiscount);
    const afterDiscount = Financial.sub(subtotal, globalDiscountAmount);
    const tax = Financial.percent(afterDiscount, state.taxRate || 0);
    const total = Financial.add(afterDiscount, tax);
    const profit = Financial.sub(afterDiscount, totalCost);

    return { subtotal, globalDiscountAmount, total, profit, totalCost, totalItemDiscounts };
  }, [state.cart, state.cartDiscount, state.taxRate]);

  const formatMoney = (amount: number) => `PKR ${Math.ceil(amount).toLocaleString()}`;

  // --- HANDLERS ---
  
  const updateItemPrice = (id: string, newPrice: string) => {
      const price = parseFloat(newPrice);
      if (!isNaN(price) && price >= 0) {
          dispatch({ type: 'UPDATE_CART_ITEM_META', payload: { id, updates: { manualPrice: price } } });
      }
  };

  const updateItemDiscount = (id: string, discount: string) => {
      const disc = parseFloat(discount);
      if (!isNaN(disc) && disc >= 0) {
          dispatch({ type: 'UPDATE_CART_ITEM_META', payload: { id, updates: { itemDiscount: disc } } });
      }
  };

  const initiateCheckout = () => {
    if (state.cart.length === 0) return;
    setAmountPaid(cartStats.total.toString());
    setPaymentMethod('cash');
    setOrderNotes('');
    setIsCheckoutModalOpen(true);
    setTimeout(() => amountPaidInputRef.current?.select(), 100);
  };

  const finalizeCheckout = () => {
    const paid = Number(amountPaid) || 0;
    if (paymentMethod !== 'credit' && paid < cartStats.total) {
      dispatch({ type: 'ADD_TOAST', payload: { message: 'Incomplete payment.', type: 'error' } });
      return;
    }
    dispatch({ type: 'CHECKOUT', payload: { paymentMethod, amountPaid: paid, notes: orderNotes } });
    setIsCheckoutModalOpen(false);
  };

  return (
    <div className="flex flex-col h-full bg-gray-50/50">
      
      {/* Scrollable Cart List */}
      <div className="flex-1 overflow-y-auto p-6 space-y-3">
          {state.cart.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-text-muted opacity-50">
                  <div className="w-24 h-24 bg-gray-200 rounded-full flex items-center justify-center mb-6">
                    <ShoppingCart size={48} className="text-gray-400" />
                  </div>
                  <p className="text-2xl font-bold">Cart is empty</p>
                  <p className="text-sm mt-2">Switch to 'Browse' tab to add items</p>
              </div>
          ) : (
              state.cart.map(item => {
                  const activePrice = item.manualPrice !== undefined ? item.manualPrice : item.price;
                  const lineTotal = (activePrice * item.qty) - (item.itemDiscount || 0);
                  const lineCost = item.costPrice * item.qty;
                  const lineProfit = lineTotal - lineCost;

                  return (
                      <div key={item.id} className="bg-white rounded-2xl p-4 border border-border shadow-sm flex items-center gap-4 hover:border-primary/20 transition-all group">
                          
                          {/* 1. Icon & Name */}
                          <div className="w-12 h-12 rounded-xl bg-gray-50 flex items-center justify-center text-primary/50 border border-gray-100 shrink-0">
                              <CategoryIcon category={item.category} size={24} />
                          </div>
                          
                          <div className="flex-1 min-w-0 grid grid-cols-12 gap-4 items-center">
                              {/* Name & Type */}
                              <div className="col-span-4">
                                  <h4 className="font-bold text-text-main text-sm truncate">{item.name}</h4>
                                  <div className="flex items-center gap-2 mt-1">
                                    <span className="text-[10px] bg-gray-100 text-gray-500 px-2 py-0.5 rounded-md uppercase tracking-wider font-bold">
                                        {item.category}
                                    </span>
                                    {/* Type Badge - Box vs Loose logic simulation */}
                                    <span className="text-[10px] bg-blue-50 text-blue-600 px-2 py-0.5 rounded-md uppercase tracking-wider font-bold flex items-center gap-1">
                                      <Box size={10} /> Loose Unit
                                    </span>
                                  </div>
                              </div>

                              {/* Qty Control */}
                              <div className="col-span-2 flex items-center justify-center">
                                <div className="flex items-center bg-gray-50 rounded-lg border border-gray-200 h-9">
                                    <button onClick={() => dispatch({ type: 'UPDATE_CART_QTY', payload: { id: item.id, qty: Math.max(1, item.qty - 1) } })} className="w-8 h-full flex items-center justify-center hover:bg-gray-100 text-gray-500 rounded-l-lg"><Minus size={14} /></button>
                                    <div className="w-10 text-center font-bold text-sm text-text-main tabular-nums">{item.qty}</div>
                                    <button onClick={() => dispatch({ type: 'UPDATE_CART_QTY', payload: { id: item.id, qty: item.qty + 1 } })} className="w-8 h-full flex items-center justify-center hover:bg-gray-100 text-gray-500 rounded-r-lg"><Plus size={14} /></button>
                                </div>
                              </div>

                              {/* Prices & Profit */}
                              <div className="col-span-2 text-center">
                                  <div className="relative">
                                      <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] text-gray-400 font-bold">SP</span>
                                      <input 
                                          type="number" 
                                          className="w-24 h-9 pl-7 pr-2 rounded-lg border border-gray-200 text-sm font-bold text-text-main text-center focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                                          value={item.manualPrice !== undefined ? item.manualPrice : item.price}
                                          onChange={(e) => updateItemPrice(item.id, e.target.value)}
                                      />
                                  </div>
                                  <div className="text-[10px] text-gray-400 mt-1">CP: {item.costPrice}</div>
                              </div>

                              {/* Discount */}
                              <div className="col-span-2 text-center">
                                  <div className="relative">
                                      <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] text-red-300 font-bold">Disc</span>
                                      <input 
                                          type="number" 
                                          className="w-20 h-9 pl-8 pr-2 rounded-lg border border-gray-200 text-sm font-bold text-red-500 text-center placeholder-red-200 focus:border-red-300 outline-none"
                                          value={item.itemDiscount || ''}
                                          placeholder="0"
                                          onChange={(e) => updateItemDiscount(item.id, e.target.value)}
                                      />
                                  </div>
                              </div>

                              {/* Totals */}
                              <div className="col-span-2 text-right">
                                  <div className="text-lg font-black text-text-main tabular-nums">{formatMoney(lineTotal)}</div>
                                  <div className={`text-xs font-bold flex items-center justify-end gap-1 ${lineProfit >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                                      <TrendingUp size={10} />
                                      Profit: {formatMoney(lineProfit)}
                                  </div>
                              </div>
                          </div>

                          {/* Delete Action */}
                          <button onClick={() => dispatch({ type: 'REMOVE_FROM_CART', payload: item.id })} className="p-2 text-gray-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors ml-2">
                              <Trash2 size={18} />
                          </button>
                      </div>
                  );
              })
          )}
      </div>

      {/* Footer: Total Bill Summary */}
      <div className="p-6 bg-white border-t border-border shadow-[0_-10px_40px_rgba(0,0,0,0.05)] z-20">
          <div className="flex gap-8 items-stretch h-32">
              
              {/* Summary Stats */}
              <div className="flex-1 grid grid-cols-2 gap-4">
                  <div className="bg-gray-50 rounded-2xl p-4 border border-gray-100 flex flex-col justify-between">
                      <p className="text-xs font-bold text-text-muted uppercase tracking-widest">Gross Total</p>
                      <div className="flex items-end justify-between">
                          <span className="text-2xl font-bold text-gray-400">{formatMoney(cartStats.subtotal)}</span>
                          {cartStats.globalDiscountAmount > 0 && (
                              <span className="text-sm font-bold text-red-500 bg-red-50 px-2 py-1 rounded">- {formatMoney(cartStats.globalDiscountAmount)} Disc</span>
                          )}
                      </div>
                  </div>
                  <div className="bg-emerald-50 rounded-2xl p-4 border border-emerald-100 flex flex-col justify-between">
                      <p className="text-xs font-bold text-emerald-700 uppercase tracking-widest flex items-center gap-2">
                          <TrendingUp size={14} /> Total Net Profit
                      </p>
                      <span className="text-3xl font-black text-emerald-600">{formatMoney(cartStats.profit)}</span>
                  </div>
              </div>

              {/* Checkout Action */}
              <div className="flex-[1.5] flex flex-col gap-2">
                  <div className="flex justify-between items-end px-2">
                      <span className="text-sm font-bold text-text-muted uppercase tracking-widest">Grand Total Payable</span>
                      <span className="text-4xl font-black text-primary">{formatMoney(cartStats.total)}</span>
                  </div>
                  <button 
                    onClick={initiateCheckout}
                    disabled={state.cart.length === 0}
                    className="flex-1 bg-primary hover:bg-blue-600 disabled:bg-gray-200 disabled:text-gray-400 disabled:cursor-not-allowed text-white rounded-2xl font-black text-2xl flex items-center justify-center gap-4 shadow-xl shadow-blue-200 transition-all active:scale-[0.98] uppercase tracking-wider"
                  >
                      <CreditCard size={32} />
                      Checkout & Print
                  </button>
              </div>
          </div>
      </div>

      {/* CHECKOUT MODAL */}
      {isCheckoutModalOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-md z-[60] flex items-center justify-center p-4 animate-[fadeIn_0.2s]">
          <div className="bg-white rounded-[48px] shadow-2xl w-full max-w-lg overflow-hidden animate-[scaleIn_0.2s_ease-out] border border-white/20">
             <div className="bg-primary p-8 text-white text-center">
                <p className="text-[10px] font-black uppercase tracking-[0.3em] opacity-60 mb-2">Total Amount Due</p>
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
                         ref={amountPaidInputRef} 
                         type="number" 
                         value={amountPaid} 
                         onChange={e => setAmountPaid(e.target.value)} 
                         onFocus={e => e.target.select()}
                         className="w-full py-4 text-4xl font-black text-center bg-gray-50 border-2 border-gray-100 rounded-2xl focus:border-primary outline-none text-primary tabular-nums" 
                         placeholder="0"
                       />
                   </div>
                )}

                <div className="space-y-3">
                   <input type="text" value={orderNotes} onChange={e => setOrderNotes(e.target.value)} placeholder="Customer Name / Notes (Optional)" className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium focus:border-primary outline-none" />
                   <div className="flex gap-3 pt-2">
                       <button onClick={() => setIsCheckoutModalOpen(false)} className="flex-1 py-4 font-bold text-gray-500 hover:bg-gray-50 rounded-xl transition-colors">Cancel</button>
                       <button onClick={finalizeCheckout} className="flex-[2] bg-emerald-500 hover:bg-emerald-600 text-white font-black py-4 rounded-xl shadow-lg shadow-emerald-200 transition-all flex items-center justify-center gap-2">
                          <DollarSign size={20} /> COMPLETE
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
