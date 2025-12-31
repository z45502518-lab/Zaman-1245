
import React, { useState } from 'react';
import { Product } from '../types';
import { useStore } from '../context/StoreContext';
import { Plus, Check } from 'lucide-react';
import { StockIndicator } from './StockIndicator';
import { CategoryIcon } from './CategoryIcon';

export const ProductCard: React.FC<{ product: Product }> = ({ product }) => {
  const { state, dispatch } = useStore();
  const [showSuccess, setShowSuccess] = useState(false);
  
  // Calculate effective stock (Real stock - quantity already in cart)
  const cartItem = state.cart.find(item => item.id === product.id);
  const qtyInCart = cartItem ? cartItem.qty : 0;
  const availableStock = product.stock - qtyInCart;

  const isOutOfStock = availableStock <= 0;
  const canSell = !isOutOfStock || state.preferences.allowNegativeStock;

  const handleAdd = () => {
    if (canSell) {
      dispatch({ type: 'ADD_TO_CART_WITH_QTY', payload: { product, qty: 1 } });
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 800);
    } else {
      dispatch({ 
        type: 'ADD_TOAST', 
        payload: { message: 'Item is out of stock', type: 'error' } 
      });
    }
  };

  return (
    <div 
      onClick={handleAdd}
      className={`bg-surface rounded-2xl p-4 border border-border shadow-[0_2px_8px_rgba(0,0,0,0.04)] transition-all duration-200 hover:shadow-[0_4px_12px_rgba(0,0,0,0.08)] hover:border-primary/30 cursor-pointer group relative overflow-hidden ${!canSell ? 'opacity-60 grayscale' : ''}`}
    >
      {/* Success Overlay */}
      {showSuccess && (
        <div className="absolute inset-0 z-50 bg-emerald-500/90 backdrop-blur-sm flex flex-col items-center justify-center animate-[fadeIn_0.2s]">
          <div className="bg-white rounded-full p-3 text-emerald-600 shadow-xl animate-[scaleIn_0.3s]">
            <Check size={32} strokeWidth={4} />
          </div>
          <p className="text-white font-black uppercase tracking-widest mt-2 text-sm">Added</p>
        </div>
      )}

      <div className="absolute top-3 right-3 z-10">
        <span className="bg-white/90 backdrop-blur-sm text-text-main text-xs font-bold px-2 py-1 rounded-lg shadow-sm border border-gray-100">
          PKR {product.price.toLocaleString()}
        </span>
      </div>
      
      <div className="h-32 mb-4 overflow-hidden rounded-xl bg-blue-50/50 flex items-center justify-center text-primary/40 group-hover:text-primary/60 group-hover:scale-110 transition-all duration-500">
        <CategoryIcon category={product.category} size={64} />
      </div>

      <div>
        <h3 className="font-semibold text-text-main mb-1 truncate">{product.name}</h3>
        <div className="flex items-end justify-between mb-2">
          <p className="text-xs text-text-muted">{product.category}</p>
          <div className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${!canSell ? 'bg-gray-200 text-gray-400' : 'bg-blue-50 text-primary group-hover:bg-primary group-hover:text-white'}`}>
            <Plus size={16} />
          </div>
        </div>
        
        <div className="space-y-2">
          <div className="flex justify-between items-center text-[10px] uppercase tracking-wider font-medium text-text-muted">
            <span>Stock Level</span>
            <span className={`${availableStock < 5 ? 'text-red-500 font-bold' : 'text-text-main'}`}>
              {availableStock} {availableStock === 1 ? 'Unit' : 'Units'}
            </span>
          </div>
          <StockIndicator current={availableStock} max={product.maxStock} />
        </div>
      </div>
    </div>
  );
};
