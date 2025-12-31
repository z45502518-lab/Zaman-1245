
import React, { useState, useEffect, useRef } from 'react';
import { useStore } from '../context/StoreContext';
import { ProductCard } from '../components/ProductCard';
import { CategoryIcon } from '../components/CategoryIcon';
import { Search, Plus, X, CornerDownLeft, ArrowUp, ArrowDown, TrendingUp, AlertCircle } from 'lucide-react';
import { CATEGORIES } from '../constants';
import { Product } from '../types';

export const POS = () => {
  const { state, dispatch } = useStore();
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  
  // Keyboard Navigation States
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [quantifyingItem, setQuantifyingItem] = useState<Product | null>(null);
  const [tempQty, setTempQty] = useState<string>('1');
  
  // Validation
  const [qtyError, setQtyError] = useState('');
  
  const searchInputRef = useRef<HTMLInputElement>(null);
  const quantityInputRef = useRef<HTMLInputElement>(null);
  const qtyInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // Helper to check actual stock availability considering cart
  const getAvailableStock = (product: Product) => {
    const inCart = state.cart.find(item => item.id === product.id)?.qty || 0;
    return product.stock - inCart;
  };

  const filteredProducts = state.products.filter(product => {
    const matchesCategory = selectedCategory === 'All' || product.category === selectedCategory;
    const matchesSearch = product.name.toLowerCase().includes(searchQuery.toLowerCase());
    
    const available = getAvailableStock(product);
    
    // Policy Check: Hide Out of Stock (Effective)
    const matchesStock = !state.preferences.hideOutOfStockInPOS || available > 0;
    
    return matchesCategory && matchesSearch && matchesStock;
  });

  const searchSuggestions = searchQuery.length > 0 
    ? state.products.filter(p => {
        const matchesName = p.name.toLowerCase().includes(searchQuery.toLowerCase());
        const available = getAvailableStock(p);
        const matchesStock = !state.preferences.hideOutOfStockInPOS || available > 0;
        return matchesName && matchesStock;
      }).slice(0, 5)
    : [];

  // Focus management
  useEffect(() => {
    if (quantifyingItem && quantityInputRef.current) {
      // Small timeout ensures modal animation or render doesn't steal focus back
      setTimeout(() => {
        quantityInputRef.current?.focus();
        quantityInputRef.current?.select();
      }, 50);
    } else if (!quantifyingItem && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [quantifyingItem]);

  const handleQuickAdd = (product: Product, qty: number = 1) => {
    const available = getAvailableStock(product);
    const canSell = available >= qty || state.preferences.allowNegativeStock;

    if (canSell) {
      dispatch({ type: 'ADD_TO_CART_WITH_QTY', payload: { product, qty } });
      setSearchQuery('');
      setSelectedIndex(-1);
      setIsFocused(false);
      setQuantifyingItem(null);
      setQtyError('');
    } else {
      // If triggered via quick search or non-modal interaction
      dispatch({ 
        type: 'ADD_TOAST', 
        payload: { message: 'Not enough stock available', type: 'error' } 
      });
    }
  };

  const initiateQuantityMode = (product: Product) => {
    const available = getAvailableStock(product);
    const canSell = available > 0 || state.preferences.allowNegativeStock;
    
    if (canSell) {
      setQuantifyingItem(product);
      setTempQty('1');
      setQtyError('');
      setIsFocused(false);
    } else {
       dispatch({ 
        type: 'ADD_TOAST', 
        payload: { message: 'Item is out of stock', type: 'error' } 
      });
    }
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      if (quantifyingItem) {
        setQuantifyingItem(null);
      } else {
        searchInputRef.current?.blur();
      }
      return;
    }

    if (searchSuggestions.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex(prev => (prev < searchSuggestions.length - 1 ? prev + 1 : prev));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex(prev => (prev > 0 ? prev - 1 : prev));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (selectedIndex >= 0 && searchSuggestions[selectedIndex]) {
        initiateQuantityMode(searchSuggestions[selectedIndex]);
      }
    }
  };

  const validateAndConfirmQty = () => {
    if (!quantifyingItem) return;
    const qtyVal = parseInt(tempQty);
    
    if (isNaN(qtyVal) || qtyVal <= 0) {
        setQtyError('Invalid Quantity');
        return;
    }

    const available = getAvailableStock(quantifyingItem);
    
    if (!state.preferences.allowNegativeStock && qtyVal > available) {
      setQtyError(`Only ${available} units available!`);
      return;
    }
    handleQuickAdd(quantifyingItem, qtyVal);
  };

  const handleQuantityKeyDown = (e: React.KeyboardEvent) => {
    if (!quantifyingItem) return;

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setTempQty(prev => (Number(prev || 0) + 1).toString());
      setQtyError('');
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const curr = Number(tempQty || 0);
      if (curr > 1) {
        setTempQty((curr - 1).toString());
        setQtyError('');
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      validateAndConfirmQty();
    } else if (e.key === 'Escape') {
      setQuantifyingItem(null);
    }
  };

  // Calculate Profit for the modal
  const calculateProfit = (product: Product, qty: number) => {
    const totalCost = product.costPrice * qty;
    const totalSell = product.price * qty;
    return totalSell - totalCost;
  };

  return (
    <div className="flex-1 h-screen overflow-hidden flex flex-col bg-background relative">
      
      {/* Quantity Adjustment Modal Overlay */}
      {quantifyingItem && (
        <div 
          className="absolute inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center"
          onClick={() => {
             // Optional: clicking background closes modal
             // setQuantifyingItem(null);
          }}
        >
          <div 
            className="bg-white rounded-3xl shadow-2xl w-[480px] overflow-hidden animate-[scaleIn_0.15s_ease-out] outline-none border border-white/20"
            onClick={e => e.stopPropagation()}
          >
            
            {/* Header */}
            <div className="bg-primary p-6 text-white">
              <h3 className="text-xl font-bold">{quantifyingItem.name}</h3>
              <p className="opacity-80 text-sm">{quantifyingItem.category} • {getAvailableStock(quantifyingItem)} available</p>
            </div>

            <div className="p-8">
              
              {/* Quantity Control */}
              <div className="flex flex-col items-center justify-center mb-8">
                <p className="text-xs font-bold text-text-muted uppercase mb-2">Quantity</p>
                <div className={`flex items-center gap-4 bg-gray-100 rounded-2xl p-2 border transition-colors ${qtyError ? 'border-red-500 bg-red-50' : 'border-gray-200 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20'}`}>
                  <button 
                    onClick={() => setTempQty(prev => Math.max(1, Number(prev || 0) - 1).toString())}
                    className="w-12 h-12 flex items-center justify-center bg-white rounded-xl shadow-sm text-text-muted hover:text-primary transition-colors"
                  >
                      <ArrowDown size={20} />
                  </button>
                  
                  <input 
                    ref={(el) => { qtyInputRefs.current[quantifyingItem.id] = el; }}
                    type="number"
                    min="1"
                    value={tempQty}
                    onChange={(e) => {
                      setTempQty(e.target.value);
                      setQtyError('');
                    }}
                    onKeyDown={handleQuantityKeyDown}
                    onFocus={(e) => e.target.select()}
                    className="text-4xl font-bold text-text-main w-32 text-center bg-transparent outline-none"
                    autoFocus
                  />

                  <button 
                     onClick={() => setTempQty(prev => (Number(prev || 0) + 1).toString())}
                     className="w-12 h-12 flex items-center justify-center bg-white rounded-xl shadow-sm text-text-muted hover:text-primary transition-colors"
                  >
                      <ArrowUp size={20} />
                  </button>
                </div>
                {qtyError ? (
                  <p className="text-red-500 font-bold text-sm mt-2 flex items-center gap-1 animate-pulse">
                    <AlertCircle size={14} /> {qtyError}
                  </p>
                ) : (
                  <p className="text-xs text-text-muted mt-2">Type or use Arrow Keys</p>
                )}
              </div>

              {/* Financials */}
              <div className="grid grid-cols-2 gap-4 mb-8">
                 <div className="bg-gray-50 p-4 rounded-2xl border border-gray-100 text-center">
                    <p className="text-xs text-text-muted uppercase font-bold mb-1">Total Price</p>
                    <p className="text-xl font-bold text-text-main">PKR {(quantifyingItem.price * (Number(tempQty) || 0)).toLocaleString()}</p>
                 </div>
                 {state.preferences.showProfitOnPOS && (
                    <div className="bg-emerald-50 p-4 rounded-2xl border border-emerald-100 text-center">
                        <p className="text-xs text-emerald-700 uppercase font-bold mb-1 flex items-center justify-center gap-1">
                          <TrendingUp size={12} /> Est. Profit
                        </p>
                        <p className="text-xl font-bold text-emerald-700">PKR {calculateProfit(quantifyingItem, Number(tempQty) || 0).toLocaleString()}</p>
                    </div>
                 )}
              </div>

              {/* Actions */}
              <div className="flex gap-3">
                <button 
                  onClick={() => setQuantifyingItem(null)}
                  className="flex-1 py-4 rounded-xl bg-gray-100 hover:bg-gray-200 text-text-main font-semibold transition-colors"
                >
                  Cancel (Esc)
                </button>
                <button 
                  onClick={validateAndConfirmQty}
                  className="flex-[2] py-4 rounded-xl bg-primary hover:bg-blue-600 text-white font-bold shadow-lg shadow-blue-200 transition-colors flex items-center justify-center gap-2"
                >
                  <CornerDownLeft size={20} />
                  Confirm Add
                </button>
              </div>

            </div>
          </div>
        </div>
      )}

      {/* Main Header */}
      <header className="px-8 py-6 bg-background sticky top-0 z-20">
        <div className="flex flex-col gap-6 mb-6">
          <div className="flex justify-between items-center">
            <div>
              <h2 className="text-2xl font-bold text-text-main">Menu</h2>
              <p className="text-text-muted">{new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
            </div>
          </div>
          
          {/* Large Search Bar Container */}
          <div className="relative w-full max-w-4xl mx-auto">
            <div className={`relative transition-all duration-200 ${isFocused ? 'scale-[1.01]' : ''}`}>
              <Search className={`absolute left-6 top-1/2 -translate-y-1/2 transition-colors ${isFocused ? 'text-primary' : 'text-gray-400'}`} size={28} />
              <input 
                ref={searchInputRef}
                type="text" 
                placeholder="Search medicine (Press Arrow Down to navigate, Esc to Cart)..." 
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSelectedIndex(-1);
                }}
                onKeyDown={handleSearchKeyDown}
                onFocus={() => setIsFocused(true)}
                onBlur={() => setTimeout(() => setIsFocused(false), 200)}
                className="w-full pl-16 pr-12 py-5 bg-white border border-border rounded-2xl text-lg font-medium shadow-sm focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 transition-all"
              />
              {searchQuery && (
                <button 
                  onClick={() => setSearchQuery('')}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-2 hover:bg-gray-100 rounded-full transition-colors"
                >
                  <X size={20} />
                </button>
              )}
            </div>

            {/* Search Suggestions Dropdown */}
            {isFocused && searchQuery.length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-2xl shadow-2xl border border-border overflow-hidden z-30">
                {searchSuggestions.length > 0 ? (
                  <ul>
                    {searchSuggestions.map((product, index) => {
                      const available = getAvailableStock(product);
                      return (
                      <li 
                        key={product.id}
                        onMouseEnter={() => setSelectedIndex(index)}
                        onClick={() => initiateQuantityMode(product)}
                        className={`px-6 py-4 cursor-pointer border-b border-gray-50 last:border-none flex justify-between items-center group transition-colors ${selectedIndex === index ? 'bg-blue-50' : 'hover:bg-gray-50'}`}
                      >
                        <div className="flex items-center gap-4">
                           <div className="w-12 h-12 rounded-lg bg-gray-100 flex items-center justify-center text-primary/70 border border-gray-200">
                             <CategoryIcon category={product.category} size={24} />
                           </div>
                          <div>
                            <p className={`font-bold text-base transition-colors ${selectedIndex === index ? 'text-primary' : 'text-text-main'}`}>{product.name}</p>
                            <div className="flex items-center gap-2 text-xs text-text-muted">
                              <span className="bg-gray-100 px-2 py-0.5 rounded">{product.category}</span>
                              <span>•</span>
                              <span className={available < 10 ? 'text-red-500 font-medium' : 'text-green-600'}>
                                {available} available
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-4">
                          <span className="font-bold text-text-main text-lg">PKR {product.price.toLocaleString()}</span>
                          <button className={`w-10 h-10 rounded-full flex items-center justify-center transition-all shadow-sm ${selectedIndex === index ? 'bg-primary text-white scale-110' : 'bg-blue-100 text-primary'}`}>
                            {selectedIndex === index ? <CornerDownLeft size={20} /> : <Plus size={20} />}
                          </button>
                        </div>
                      </li>
                    )})}
                  </ul>
                ) : (
                  <div className="p-8 text-center text-text-muted flex flex-col items-center">
                    <div className="w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center mb-3 text-gray-400">
                       <Search size={24} />
                    </div>
                    <p className="font-medium">No products found</p>
                    <p className="text-sm mt-1">Try searching for a different name or category</p>
                  </div>
                )}
              </div>
            )}
            {/* Keyboard hint */}
            {isFocused && searchQuery.length > 0 && searchSuggestions.length > 0 && (
              <div className="absolute top-full right-0 mt-[-3rem] mr-4 z-40 hidden md:block">
                 <span className="text-[10px] font-medium text-gray-400 bg-white px-2 py-1 rounded border border-gray-200 shadow-sm">
                   Use <ArrowUp size={10} className="inline"/> <ArrowDown size={10} className="inline"/> to navigate, <CornerDownLeft size={10} className="inline"/> to select
                 </span>
              </div>
            )}
          </div>
        </div>

        {/* Category Pills */}
        <div className="flex gap-3 overflow-x-auto pb-2 no-scrollbar justify-center">
          {CATEGORIES.map(cat => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-6 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-all ${
                selectedCategory === cat 
                  ? 'bg-text-main text-white shadow-lg shadow-gray-200 scale-105' 
                  : 'bg-white text-text-muted hover:bg-gray-100 border border-border hover:border-gray-300'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </header>

      {/* Product Grid */}
      <div className="flex-1 overflow-y-auto px-8 pb-8">
        {filteredProducts.length > 0 ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-6 max-w-[1600px] mx-auto">
            {filteredProducts.map(product => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center h-64 text-text-muted">
            <Search size={48} className="mb-4 opacity-20" />
            <p className="text-lg font-medium">No products match your search</p>
            <button 
               onClick={() => { setSearchQuery(''); setSelectedCategory('All'); }}
               className="mt-4 text-primary hover:underline"
            >
              Clear filters
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
