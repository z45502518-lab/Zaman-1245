
import React, { createContext, useContext, useReducer, useEffect, ReactNode } from 'react';
import { Product, CartItem, Order, User, ToastMessage, View, Purchase, LedgerEntry, PaymentMethod, NotebookEntry, PaymentRecord } from '../types';
import { MOCK_PRODUCTS } from '../constants';
import { Financial } from '../utils/math';

interface State {
  products: Product[];
  cart: CartItem[];
  cartDiscount: number;
  taxRate: number;
  orders: Order[];
  purchases: Purchase[];
  ledger: LedgerEntry[];
  notebook: NotebookEntry[];
  user: User | null;
  toasts: ToastMessage[];
  currentView: View;
  security: {
    adminPin: string;
    staffPin: string;
  };
  preferences: {
    allowNegativeStock: boolean;
    showProfitOnPOS: boolean;
    hideOutOfStockInPOS: boolean;
    hideUnpricedInPOS: boolean; // Global Filter Setting
    lowStockThreshold: number;
  };
  isLoaded: boolean;
}

type Action =
  | { type: 'INIT_DATA' }
  | { type: 'LOGIN'; payload: User }
  | { type: 'LOGOUT' }
  | { type: 'ADD_TO_CART'; payload: Product }
  | { type: 'ADD_TO_CART_WITH_QTY'; payload: { product: Product; qty: number } }
  | { type: 'REMOVE_FROM_CART'; payload: string }
  | { type: 'CLEAR_CART' }
  | { type: 'UPDATE_CART_QTY'; payload: { id: string; qty: number } }
  | { type: 'UPDATE_CART_ITEM_META'; payload: { id: string; updates: Partial<CartItem> } }
  | { type: 'UPDATE_CART_PRICE'; payload: { id: string; price: number } }
  | { type: 'SET_DISCOUNT'; payload: number }
  | { type: 'SET_TAX_RATE'; payload: number }
  | { type: 'CHECKOUT'; payload: { paymentMethod: PaymentMethod; amountPaid: number; notes?: string; customerName?: string } }
  | { type: 'UPDATE_ORDER'; payload: Order }
  | { type: 'SAVE_PAYMENT'; payload: { orderId: string; payment: PaymentRecord } }
  | { type: 'DELETE_PAYMENT'; payload: { orderId: string; paymentId: string } }
  | { type: 'DELETE_ORDER'; payload: string }
  | { type: 'NAVIGATE'; payload: View }
  | { type: 'ADD_TOAST'; payload: Omit<ToastMessage, 'id'> }
  | { type: 'REMOVE_TOAST'; payload: string }
  | { type: 'UPDATE_PRODUCT'; payload: Product }
  | { type: 'ADD_PRODUCT'; payload: Omit<Product, 'id'> & { id?: string } }
  | { type: 'DELETE_PRODUCT'; payload: string }
  | { type: 'BATCH_UPDATE_PRODUCTS'; payload: Product[] }
  | { type: 'BATCH_IMPORT_PRODUCTS'; payload: Product[] }
  | { type: 'ADD_PURCHASE'; payload: Omit<Purchase, 'id' | 'date' | 'productName'> & { salePrice?: number; paymentMethod?: 'cash' | 'jazzcash' | 'bank' } }
  | { type: 'BATCH_ADD_PURCHASE'; payload: Array<Omit<Purchase, 'id' | 'date' | 'productName'> & { salePrice?: number; paymentMethod?: 'cash' | 'jazzcash' | 'bank' }> }
  | { type: 'UPDATE_PURCHASE'; payload: Purchase & { salePrice?: number } }
  | { type: 'UPDATE_INVOICE'; payload: { invoiceId: string; items: any[]; supplier: string; date: string; paymentMethod: string } }
  | { type: 'DELETE_PURCHASE'; payload: string }
  | { type: 'ADD_LEDGER_ENTRY'; payload: Omit<LedgerEntry, 'id' | 'date'> }
  | { type: 'UPDATE_LEDGER_ENTRY'; payload: LedgerEntry }
  | { type: 'DELETE_LEDGER_ENTRY'; payload: string }
  | { type: 'ADD_NOTEBOOK_ENTRY'; payload: Omit<NotebookEntry, 'id' | 'date'> }
  | { type: 'DELETE_NOTEBOOK_ENTRY'; payload: string }
  | { type: 'UPDATE_SECURITY'; payload: { adminPin: string; staffPin: string } }
  | { type: 'UPDATE_PREFERENCES'; payload: { allowNegativeStock: boolean; showProfitOnPOS: boolean; hideOutOfStockInPOS: boolean; hideUnpricedInPOS: boolean; lowStockThreshold: number } }
  | { type: 'RESTORE_DATA'; payload: any }
  | { type: 'SYNC_WITH_SERVER'; payload: any }
  | { type: 'CLEAR_SALES' }
  | { type: 'RESET_PRODUCT_VALUES' }
  | { type: 'RESET_PROFIT_MARGINS' }
  | { type: 'DELETE_ALL_PRODUCTS' }
  | { type: 'DELETE_RECENT_PRODUCTS' }
  | { type: 'FACTORY_RESET' }
  | { type: 'REPAIR_DB_INTEGRITY' }
  | { type: 'BATCH_UPDATE_CUSTOMER_NAME'; payload: { oldName: string; newName: string } };

const initialState: State = {
  products: MOCK_PRODUCTS,
  cart: [],
  cartDiscount: 0,
  taxRate: 0,
  orders: [],
  purchases: [],
  ledger: [],
  notebook: [],
  user: null,
  toasts: [],
  currentView: 'login',
  security: { adminPin: '1234', staffPin: '0000' },
  preferences: { 
    allowNegativeStock: false, 
    showProfitOnPOS: true, 
    hideOutOfStockInPOS: false,
    hideUnpricedInPOS: false, // Default false to allow configuration
    lowStockThreshold: 5 
  },
  isLoaded: false
};

const StoreContext = createContext<{ state: State; dispatch: React.Dispatch<Action> } | undefined>(undefined);

const storeReducer = (state: State, action: Action): State => {
  switch (action.type) {
    case 'RESTORE_DATA': {
      const backup = action.payload;
      if (!backup || Object.keys(backup).length === 0) {
        return { ...state, isLoaded: true };
      }

      return {
        ...state,
        products: Array.isArray(backup.products) ? backup.products : state.products,
        orders: backup.orders || [],
        purchases: backup.purchases || [],
        ledger: backup.ledger || [],
        notebook: backup.notebook_entries || backup.notebook || [], // Support both keys
        security: backup.security || state.security,
        preferences: { ...state.preferences, ...(backup.preferences || {}) },
        cart: [], 
        cartDiscount: 0,
        taxRate: 0,
        toasts: state.isLoaded ? [...state.toasts, { id: Math.random().toString(), message: 'Data restored successfully', type: 'success' }] : state.toasts,
        isLoaded: true
      };
    }

    case 'SYNC_WITH_SERVER': {
      const backup = action.payload;
      if (!backup || Object.keys(backup).length === 0) {
        return { 
           ...state, 
           toasts: [...state.toasts, { id: Math.random().toString(), message: 'Sync failed or empty data', type: 'error' }] 
        };
      }

      return {
        ...state,
        products: Array.isArray(backup.products) ? backup.products : state.products,
        orders: backup.orders || state.orders,
        purchases: backup.purchases || state.purchases,
        ledger: backup.ledger || state.ledger,
        notebook: backup.notebook_entries || backup.notebook || state.notebook,
        security: backup.security || state.security,
        preferences: { ...state.preferences, ...(backup.preferences || {}) },
        cart: state.cart,
        cartDiscount: state.cartDiscount,
        taxRate: state.taxRate,
        user: state.user,
        currentView: state.currentView,
        toasts: [...state.toasts, { id: Math.random().toString(), message: 'System synchronized', type: 'success' }],
        isLoaded: true
      };
    }

    // ... (All other cases remain identical to original)
    
    case 'LOGIN':
      localStorage.setItem('pos_user', JSON.stringify(action.payload));
      return { ...state, user: action.payload, currentView: 'dashboard' };

    case 'LOGOUT':
      localStorage.removeItem('pos_user');
      localStorage.removeItem('pos_view');
      return { ...state, user: null, currentView: 'login', cart: [], cartDiscount: 0, taxRate: 0 };

    case 'NAVIGATE':
      localStorage.setItem('pos_view', action.payload);
      return { ...state, currentView: action.payload };

    case 'ADD_TO_CART_WITH_QTY': {
      const { product, qty } = action.payload;
      const defaultMode = 'unit'; 
      const existingItem = state.cart.find(item => item.id === product.id);
      
      const currentQtyInCart = state.cart
        .filter(i => i.id === product.id)
        .reduce((sum, i) => sum + i.qty, 0);

      if (product.stock < (currentQtyInCart + qty) && !state.preferences.allowNegativeStock) {
         return { ...state, toasts: [...state.toasts, { id: Math.random().toString(), message: 'Not enough stock!', type: 'error' }] };
      }

      let updatedCart;
      if (existingItem) {
        updatedCart = state.cart.map(item => 
          (item.id === product.id) ? { ...item, qty: item.qty + qty } : item
        );
      } else {
        updatedCart = [...state.cart, { 
          ...product, 
          qty, 
          saleType: defaultMode as any, 
          itemDiscount: 0, 
          manualPrice: undefined,
          manualCost: undefined,
          itemTax: 0,
          itemTaxType: 'percent'
        }];
      }
      return { ...state, cart: updatedCart };
    }

    case 'UPDATE_CART_QTY': {
      const { id, qty } = action.payload;
      const updatedCart = state.cart.map(i => i.id === id ? { ...i, qty } : i).filter(i => i.qty > 0);
      return { ...state, cart: updatedCart };
    }

    case 'UPDATE_CART_ITEM_META': {
      const { id, updates } = action.payload;
      const updatedCart = state.cart.map(item => {
        if (item.id === id) {
           return { ...item, ...updates };
        }
        return item;
      });
      return { ...state, cart: updatedCart };
    }

    case 'SET_DISCOUNT': 
      return { ...state, cartDiscount: Math.max(0, Math.min(100, action.payload)) };

    case 'SET_TAX_RATE': 
      return { ...state, taxRate: Math.max(0, Math.min(100, action.payload)) };

    case 'REMOVE_FROM_CART': {
      const updatedCart = state.cart.filter(i => i.id !== action.payload);
      return { ...state, cart: updatedCart };
    }

    case 'CLEAR_CART': {
      return { ...state, cart: [], cartDiscount: 0, taxRate: 0 };
    }

    case 'CHECKOUT': {
      if (state.cart.length === 0) return state;
      const { paymentMethod, amountPaid, notes, customerName } = action.payload;

      let subtotal = 0;
      let totalItemTax = 0;

      state.cart.forEach(item => {
        const multiplier = 1; 
        const basePrice = item.manualPrice !== undefined ? item.manualPrice : (item.price * multiplier);
        const lineVal = (basePrice * item.qty) - (item.itemDiscount || 0);
        subtotal = Financial.add(subtotal, lineVal);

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

      const discountAmount = Financial.percent(subtotal, state.cartDiscount);
      const afterDiscount = Financial.sub(subtotal, discountAmount);
      const globalTax = Financial.percent(afterDiscount, state.taxRate);
      
      const total = Financial.add(afterDiscount, Financial.add(globalTax, totalItemTax));

      const maxId = state.orders.reduce((max, o) => {
        const idNum = parseInt(o.id);
        return !isNaN(idNum) && idNum > max ? idNum : max;
      }, 1000); 
      const newOrderId = (maxId + 1).toString();

      let initialPayment = paymentMethod === 'credit' ? 0 : Math.min(total, amountPaid);
      let initialStatus: Order['status'] = 'pending';
      if (paymentMethod !== 'credit') {
        if (initialPayment >= total) initialStatus = 'completed';
        else if (initialPayment > 0) initialStatus = 'partial';
      }

      const paymentId = Math.random().toString(36).substr(2, 9);
      const initialPaymentRecord: PaymentRecord[] = initialPayment > 0 ? [{
        id: paymentId,
        date: new Date().toISOString(),
        amount: initialPayment,
        method: paymentMethod as any,
        balanceSnapshot: { previousPending: total, newPending: Math.max(0, total - initialPayment) }
      }] : [];

      const frozenItems = state.cart.map(item => ({
        ...item,
        costPrice: item.manualCost !== undefined ? item.manualCost : item.costPrice 
      }));

      const newOrder: Order = {
        id: newOrderId,
        customerName: customerName || (notes ? notes.split(' ')[0] : 'Walk-in Customer'),
        items: frozenItems,
        subtotal,
        discountPercent: state.cartDiscount,
        discountAmount,
        taxRate: state.taxRate,
        tax: Financial.add(globalTax, totalItemTax), 
        total,
        date: new Date().toISOString(),
        status: initialStatus,
        paymentMethod,
        amountPaid: initialPayment,
        paymentHistory: initialPaymentRecord,
        change: Math.max(0, amountPaid - total),
        notes
      };

      const updatedProducts = state.products.map(p => {
        const cartItems = state.cart.filter(item => item.id === p.id);
        if (cartItems.length > 0) {
          let deduction = 0;
          cartItems.forEach(cItem => {
             const multiplier = cItem.saleType === 'pack' ? (cItem.packSize || 1) : 1;
             deduction += cItem.qty * multiplier;
          });
          return { ...p, stock: p.stock - deduction };
        }
        return p;
      });

      let updatedLedger = state.ledger;
      if (initialPayment > 0) {
         const newLedgerEntry: LedgerEntry = {
          id: Math.random().toString(36).substr(2, 9),
          date: new Date().toISOString(),
          description: `Sale Order #${newOrderId}`,
          amount: initialPayment,
          type: 'credit', 
          account: (paymentMethod === 'credit' ? 'cash' : paymentMethod) as any, 
          status: 'cleared',
          orderId: newOrderId,
          paymentId: paymentId
        };
        updatedLedger = [newLedgerEntry, ...state.ledger];
      }

      return { 
        ...state, 
        products: updatedProducts, 
        cart: [], 
        cartDiscount: 0, 
        taxRate: 0,
        orders: [newOrder, ...state.orders],
        ledger: updatedLedger
      };
    }

    case 'SAVE_PAYMENT': {
      const { orderId, payment } = action.payload;
      const orderIndex = state.orders.findIndex(o => o.id === orderId);
      if (orderIndex === -1) return state;

      const order = state.orders[orderIndex];
      let history = order.paymentHistory || [];
      const existingIndex = history.findIndex(p => p.id === payment.id);
      let isNew = false;
      let updatedLedger = [...state.ledger];
      let previousPending = Math.max(0, order.total - order.amountPaid);
      let newPending = previousPending;

      if (existingIndex > -1) {
        history = history.map(p => p.id === payment.id ? { ...payment, balanceSnapshot: p.balanceSnapshot } : p);
        updatedLedger = updatedLedger.map(entry => {
          if (entry.paymentId === payment.id) {
            return {
              ...entry,
              date: payment.date,
              amount: payment.amount,
              account: payment.method as any,
              description: `Payment: Order #${order.id} (${order.customerName})`
            };
          }
          return entry;
        });
      } else {
        isNew = true;
        previousPending = Math.max(0, order.total - order.amountPaid);
        newPending = Math.max(0, previousPending - payment.amount);
        history = [...history, { ...payment, balanceSnapshot: { previousPending, newPending } }];
      }

      const newAmountPaid = history.reduce((sum, p) => Financial.add(sum, p.amount), 0);
      let newStatus: Order['status'] = newAmountPaid >= order.total ? 'completed' : (newAmountPaid > 0 ? 'partial' : 'pending');

      const updatedOrders = [...state.orders];
      updatedOrders[orderIndex] = { ...order, amountPaid: newAmountPaid, paymentHistory: history, status: newStatus };

      if (isNew) {
        updatedLedger = [{
          id: Math.random().toString(36).substr(2, 9),
          date: payment.date,
          description: `Payment: Order #${order.id} (${order.customerName})`,
          amount: payment.amount,
          type: 'credit',
          account: payment.method as any,
          status: 'cleared',
          orderId: order.id,
          paymentId: payment.id 
        }, ...updatedLedger];
      }

      return { ...state, orders: updatedOrders, ledger: updatedLedger, toasts: [...state.toasts, { id: Math.random().toString(), message: isNew ? 'Payment Recorded' : 'Payment updated', type: 'success' }] };
    }

    case 'UPDATE_ORDER': {
      const updatedOrder = action.payload;
      const oldOrder = state.orders.find(o => o.id === updatedOrder.id);
      
      if (!oldOrder) return state;

      let tempProducts = [...state.products];
      oldOrder.items.forEach(item => {
        const productIndex = tempProducts.findIndex(p => p.id === item.id);
        if (productIndex > -1) {
          const multiplier = item.saleType === 'pack' ? (item.packSize || 1) : 1;
          tempProducts[productIndex] = {
            ...tempProducts[productIndex],
            stock: tempProducts[productIndex].stock + (item.qty * multiplier)
          };
        }
      });

      updatedOrder.items.forEach(item => {
        const productIndex = tempProducts.findIndex(p => p.id === item.id);
        if (productIndex > -1) {
          const multiplier = item.saleType === 'pack' ? (item.packSize || 1) : 1;
          tempProducts[productIndex] = {
            ...tempProducts[productIndex],
            stock: tempProducts[productIndex].stock - (item.qty * multiplier)
          };
        }
      });

      let updatedLedger = state.ledger.filter(l => l.orderId !== updatedOrder.id);

      if (updatedOrder.paymentHistory && updatedOrder.paymentHistory.length > 0) {
          const newEntries = updatedOrder.paymentHistory.map(p => ({
              id: Math.random().toString(36).substr(2, 9),
              date: p.date, 
              description: `Sale Order #${updatedOrder.id} (${updatedOrder.customerName})`,
              amount: p.amount,
              type: 'credit',
              account: (p.method === 'credit' ? 'cash' : p.method) as any,
              status: 'cleared',
              orderId: updatedOrder.id,
              paymentId: p.id
          } as LedgerEntry));
          
          updatedLedger = [...newEntries, ...updatedLedger].sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      }

      const updatedOrders = state.orders.map(o => o.id === updatedOrder.id ? updatedOrder : o);

      return { 
        ...state, 
        products: tempProducts, 
        orders: updatedOrders,
        ledger: updatedLedger,
        toasts: [...state.toasts, { id: Math.random().toString(), message: 'Order & Ledger updated', type: 'success' }] 
      };
    }

    case 'DELETE_ORDER': {
      const orderId = action.payload;
      const orderToRemove = state.orders.find(o => o.id === orderId);
      if (!orderToRemove) return state;

      const updatedProducts = [...state.products];
      orderToRemove.items.forEach(item => {
        const pIdx = updatedProducts.findIndex(p => p.id === item.id);
        if (pIdx > -1) {
           const multiplier = item.saleType === 'pack' ? (item.packSize || 1) : 1;
           updatedProducts[pIdx] = { 
             ...updatedProducts[pIdx], 
             stock: updatedProducts[pIdx].stock + (item.qty * multiplier)
           };
        }
      });

      return { 
        ...state, 
        products: updatedProducts, 
        orders: state.orders.filter(o => o.id !== orderId), 
        ledger: state.ledger.filter(l => l.orderId !== orderId),
        toasts: [...state.toasts, { id: Math.random().toString(), message: 'Sale deleted. Stock restored.', type: 'info' }]
      };
    }

    case 'UPDATE_PRODUCT': {
      const updatedProducts = state.products.map(p => p.id === action.payload.id ? action.payload : p);
      return { ...state, products: updatedProducts };
    }

    case 'ADD_PRODUCT': {
      const newProduct: Product = { 
        ...action.payload, 
        id: action.payload.id || Math.random().toString(36).substr(2, 9), 
        createdAt: new Date().toISOString(),
        allowLooseSale: action.payload.allowLooseSale ?? true,
        allowPackSale: action.payload.allowPackSale ?? true
      };
      return { ...state, products: [newProduct, ...state.products] };
    }

    case 'DELETE_PRODUCT': {
      return { ...state, products: state.products.filter(p => p.id !== action.payload), cart: state.cart.filter(item => item.id !== action.payload) };
    }

    case 'BATCH_UPDATE_CUSTOMER_NAME': {
        const { oldName, newName } = action.payload;
        if (!oldName || !newName || oldName === newName) return state;

        const updatedOrders = state.orders.map(order => 
            order.customerName === oldName ? { ...order, customerName: newName } : order
        );

        const updatedLedger = state.ledger.map(entry => {
            if (entry.description && entry.description.includes(oldName)) {
                return { ...entry, description: entry.description.replace(oldName, newName) };
            }
            return entry;
        });

        return { 
            ...state, 
            orders: updatedOrders,
            ledger: updatedLedger,
            toasts: [...state.toasts, { id: Math.random().toString(), message: `Customer renamed to ${newName}`, type: 'success' }] 
        };
    }

    case 'ADD_PURCHASE': {
        const { salePrice, paymentMethod, ...purchaseData } = action.payload;
        const newPurchase: Purchase = {
            ...purchaseData,
            id: Math.random().toString(36).substr(2, 9),
            date: new Date().toISOString(),
            productName: state.products.find(p => p.id === purchaseData.productId)?.name || 'Unknown Item',
            paymentMethod: paymentMethod || 'jazzcash'
        };

        const updatedProducts = state.products.map(p => {
            if (p.id === purchaseData.productId) {
                return {
                    ...p,
                    stock: p.stock + purchaseData.quantity,
                    costPrice: purchaseData.costPrice,
                    price: salePrice !== undefined ? salePrice : p.price 
                };
            }
            return p;
        });

        const purchaseLedger: LedgerEntry = {
            id: Math.random().toString(36).substr(2, 9),
            date: new Date().toISOString(),
            description: `Stock Purchase: ${newPurchase.productName}`,
            amount: purchaseData.totalCost,
            type: 'debit',
            account: paymentMethod || 'jazzcash', 
            status: 'cleared'
        };

        return { 
            ...state, 
            purchases: [newPurchase, ...state.purchases], 
            products: updatedProducts,
            ledger: [purchaseLedger, ...state.ledger]
        };
    }

    case 'BATCH_ADD_PURCHASE': {
      const purchaseList = action.payload;
      const newPurchases: Purchase[] = [];
      const invoiceId = Math.random().toString(36).substr(2, 9); 
      
      let updatedProducts = [...state.products];
      let batchTotalCost = 0;
      const now = new Date().toISOString();
      const paymentMethod = purchaseList[0]?.paymentMethod || 'jazzcash'; 
      const supplierName = purchaseList[0]?.supplier || 'Unknown Supplier';

      purchaseList.forEach(data => {
        const { salePrice, paymentMethod: itemPM, ...purchaseData } = data;
        const purchaseId = Math.random().toString(36).substr(2, 9);
        const productName = updatedProducts.find(p => p.id === purchaseData.productId)?.name || 'Unknown Item';

        const newPurchase: Purchase = {
          ...purchaseData,
          id: purchaseId,
          invoiceId: invoiceId, 
          date: now,
          productName,
          paymentMethod: itemPM || 'jazzcash'
        };
        newPurchases.push(newPurchase);
        
        batchTotalCost += purchaseData.totalCost;

        updatedProducts = updatedProducts.map(p => {
          if (p.id === purchaseData.productId) {
            return {
              ...p,
              stock: p.stock + purchaseData.quantity,
              costPrice: purchaseData.costPrice,
              price: salePrice !== undefined ? salePrice : p.price
            };
          }
          return p;
        });
      });

      const purchaseLedger: LedgerEntry = {
          id: Math.random().toString(36).substr(2, 9),
          date: now,
          description: `Stock Invoice: ${supplierName} (${purchaseList.length} items)`,
          amount: batchTotalCost,
          type: 'debit',
          account: paymentMethod,
          status: 'cleared'
      };

      return {
        ...state,
        purchases: [...newPurchases, ...state.purchases],
        products: updatedProducts,
        ledger: [purchaseLedger, ...state.ledger]
      };
    }

    case 'UPDATE_INVOICE': {
      const { invoiceId, items, supplier, date, paymentMethod } = action.payload;
      const oldPurchases = state.purchases.filter(p => (p.invoiceId === invoiceId) || (p.id === invoiceId));
      if (oldPurchases.length === 0) return state;

      let updatedProducts = [...state.products];
      let updatedPurchases = [...state.purchases];
      
      const oldGrandTotal = oldPurchases.reduce((sum, p) => sum + p.totalCost, 0);
      const newGrandTotal = items.reduce((sum, i) => sum + i.totalCost, 0);
      const costDiff = newGrandTotal - oldGrandTotal;

      const processedIds = new Set();

      items.forEach(newItem => {
          if (newItem.id) {
              processedIds.add(newItem.id);
              const oldItem = oldPurchases.find(p => p.id === newItem.id);
              if (oldItem) {
                  const qtyDiff = newItem.quantity - oldItem.quantity;
                  const pIndex = updatedProducts.findIndex(p => p.id === newItem.productId);
                  if (pIndex > -1) {
                      updatedProducts[pIndex] = {
                          ...updatedProducts[pIndex],
                          stock: updatedProducts[pIndex].stock + qtyDiff,
                          costPrice: newItem.costPrice,
                          price: newItem.salePrice
                      };
                  }
                  updatedPurchases = updatedPurchases.map(p => p.id === newItem.id ? {
                      ...p,
                      quantity: newItem.quantity,
                      costPrice: newItem.costPrice,
                      salePrice: newItem.salePrice,
                      taxAmount: newItem.taxAmount,
                      totalCost: newItem.totalCost,
                      supplier,
                      date,
                      paymentMethod: paymentMethod as 'cash' | 'jazzcash' | 'bank',
                      inputQuantity: newItem.quantity
                  } : p);
              }
          } else {
              const newId = Math.random().toString(36).substr(2, 9);
              const newPurchase: Purchase = {
                  id: newId,
                  invoiceId,
                  productId: newItem.productId,
                  productName: newItem.productName,
                  quantity: newItem.quantity,
                  costPrice: newItem.costPrice,
                  salePrice: newItem.salePrice,
                  taxAmount: newItem.taxAmount,
                  totalCost: newItem.totalCost,
                  inputQuantity: newItem.quantity,
                  date,
                  supplier,
                  paymentMethod: paymentMethod as 'cash' | 'jazzcash' | 'bank'
              };
              updatedPurchases = [newPurchase, ...updatedPurchases];
              const pIndex = updatedProducts.findIndex(p => p.id === newItem.productId);
              if (pIndex > -1) {
                  updatedProducts[pIndex] = {
                      ...updatedProducts[pIndex],
                      stock: updatedProducts[pIndex].stock + newItem.quantity,
                      costPrice: newItem.costPrice,
                      price: newItem.salePrice
                  };
              }
          }
      });

      oldPurchases.forEach(oldP => {
          if (!processedIds.has(oldP.id)) {
               const pIndex = updatedProducts.findIndex(p => p.id === oldP.productId);
               if (pIndex > -1) {
                   updatedProducts[pIndex] = {
                       ...updatedProducts[pIndex],
                       stock: Math.max(0, updatedProducts[pIndex].stock - oldP.quantity)
                   };
               }
               updatedPurchases = updatedPurchases.filter(p => p.id !== oldP.id);
          }
      });

      let newLedger = [...state.ledger];
      if (Math.abs(costDiff) > 0) {
          const type = costDiff > 0 ? 'debit' : 'credit'; 
          const entry: LedgerEntry = {
              id: Math.random().toString(36).substr(2, 9),
              date: new Date().toISOString(),
              description: `Invoice Correction: ${supplier || 'Stock'}`,
              amount: Math.abs(costDiff),
              type,
              account: paymentMethod as any,
              status: 'cleared'
          };
          newLedger = [entry, ...newLedger];
      }

      return {
          ...state,
          products: updatedProducts,
          purchases: updatedPurchases,
          ledger: newLedger,
          toasts: [...state.toasts, { id: Math.random().toString(), message: 'Invoice updated successfully', type: 'success' }]
      };
    }

    case 'UPDATE_PURCHASE': {
        const { salePrice, ...updatedPurchase } = action.payload;
        const oldPurchase = state.purchases.find(p => p.id === updatedPurchase.id);
        if (!oldPurchase) return state;

        const qtyDiff = updatedPurchase.quantity - oldPurchase.quantity; 
        const costDiff = updatedPurchase.totalCost - oldPurchase.totalCost;

        const updatedProducts = state.products.map(p => {
            if (p.id === updatedPurchase.productId) {
                let newStock = p.stock + qtyDiff;
                
                return {
                    ...p,
                    stock: newStock,
                    costPrice: updatedPurchase.costPrice, 
                    price: salePrice !== undefined ? salePrice : p.price 
                };
            }
            return p;
        });

        let newLedger = [...state.ledger];
        if (costDiff !== 0) {
            const type = costDiff > 0 ? 'debit' : 'credit'; 
            const entry: LedgerEntry = {
                id: Math.random().toString(36).substr(2, 9),
                date: new Date().toISOString(),
                description: `Correction: Purchase ${updatedPurchase.productName}`,
                amount: Math.abs(costDiff),
                type: type,
                account: updatedPurchase.paymentMethod || 'jazzcash',
                status: 'cleared'
            };
            newLedger = [entry, ...newLedger];
        }

        const updatedPurchases = state.purchases.map(p => p.id === updatedPurchase.id ? updatedPurchase : p);

        return {
            ...state,
            products: updatedProducts,
            purchases: updatedPurchases,
            ledger: newLedger,
            toasts: [...state.toasts, { id: Math.random().toString(), message: 'Purchase record updated', type: 'success' }]
        };
    }

    case 'DELETE_PURCHASE': {
        const purchaseId = action.payload;
        const purchase = state.purchases.find(p => p.id === purchaseId);
        if (!purchase) return state;

        const updatedProducts = state.products.map(p => {
            if (p.id === purchase.productId) {
                return { ...p, stock: Math.max(0, p.stock - purchase.quantity) };
            }
            return p;
        });

        const reversionEntry: LedgerEntry = {
          id: Math.random().toString(36).substr(2, 9),
          date: new Date().toISOString(),
          description: `Reversal: Purchase of ${purchase.productName}`,
          amount: purchase.totalCost,
          type: 'credit', 
          account: (purchase.paymentMethod || 'jazzcash') as any, 
          status: 'cleared'
        };

        return {
            ...state,
            purchases: state.purchases.filter(p => p.id !== purchaseId),
            products: updatedProducts,
            ledger: [reversionEntry, ...state.ledger]
        };
    }

    case 'ADD_TOAST': return { ...state, toasts: [...state.toasts, { ...action.payload, id: Math.random().toString() }] };
    case 'REMOVE_TOAST': return { ...state, toasts: state.toasts.filter(t => t.id !== action.payload) };
    case 'UPDATE_SECURITY': return { ...state, security: action.payload };
    case 'UPDATE_PREFERENCES': return { ...state, preferences: action.payload };
    case 'NAVIGATE': return { ...state, currentView: action.payload };
    case 'BATCH_UPDATE_PRODUCTS': return { ...state, products: action.payload };
    case 'BATCH_IMPORT_PRODUCTS': return { ...state, products: [...action.payload, ...state.products] };
    case 'ADD_LEDGER_ENTRY': return { ...state, ledger: [{ ...action.payload, id: Math.random().toString(36).substr(2, 9), date: new Date().toISOString() }, ...state.ledger] };
    case 'UPDATE_LEDGER_ENTRY': return { ...state, ledger: state.ledger.map(l => l.id === action.payload.id ? action.payload : l) };
    case 'DELETE_LEDGER_ENTRY': return { ...state, ledger: state.ledger.filter(l => l.id !== action.payload) };
    case 'ADD_NOTEBOOK_ENTRY': return { ...state, notebook: [{ ...action.payload, id: Math.random().toString(36).substr(2, 9), date: new Date().toISOString() }, ...state.notebook] };
    case 'DELETE_NOTEBOOK_ENTRY': return { ...state, notebook: state.notebook.filter(n => n.id !== action.payload) };
    case 'CLEAR_SALES': return { ...state, orders: [], ledger: [] };
    case 'RESET_PRODUCT_VALUES': return { ...state, products: state.products.map(p => ({ ...p, stock: 0, costPrice: 0, price: 0, profitMargin: 0 })) };
    case 'RESET_PROFIT_MARGINS': return { ...state, products: state.products.map(p => ({ ...p, profitMargin: 0 })) };
    case 'DELETE_ALL_PRODUCTS': return { ...state, products: [] };
    case 'DELETE_RECENT_PRODUCTS': const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(); return { ...state, products: state.products.filter(p => (p.createdAt || '') < oneDayAgo) };
    case 'FACTORY_RESET': return { ...initialState, isLoaded: true };

    default:
      return state;
  }
};

export const StoreProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [state, dispatch] = useReducer(storeReducer, initialState);

  useEffect(() => {
    const fetchData = async () => {
      const savedUser = localStorage.getItem('pos_user');
      const savedView = localStorage.getItem('pos_view');
      if (savedUser) dispatch({ type: 'LOGIN', payload: JSON.parse(savedUser) });
      if (savedView) dispatch({ type: 'NAVIGATE', payload: savedView as View });

      try {
        const response = await fetch('/api/db');
        if (response.ok) {
          const data = await response.json();
          dispatch({ type: 'RESTORE_DATA', payload: data });
        } else {
          dispatch({ type: 'RESTORE_DATA', payload: {} });
        }
      } catch (error) {
        dispatch({ type: 'RESTORE_DATA', payload: {} });
      }
    };
    fetchData();
  }, []);

  useEffect(() => {
    if (!state.isLoaded) return;
    const saveData = async () => {
      try {
        const dataToSave = {
          products: state.products,
          orders: state.orders,
          purchases: state.purchases,
          ledger: state.ledger,
          notebook_entries: state.notebook,
          security: state.security,
          preferences: state.preferences
        };
        await fetch('/api/db', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(dataToSave)
        });
      } catch (error) {}
    };
    saveData();
  }, [state.products, state.orders, state.purchases, state.ledger, state.notebook, state.security, state.preferences, state.isLoaded]);

  return <StoreContext.Provider value={{ state, dispatch }}>{children}</StoreContext.Provider>;
};

export const useStore = () => {
  const context = useContext(StoreContext);
  if (!context) throw new Error('useStore must be used within a StoreProvider');
  return context;
};
