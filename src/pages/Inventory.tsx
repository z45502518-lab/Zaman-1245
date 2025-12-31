
import React, { useState, useEffect, useMemo } from 'react';
import { useStore } from '../context/StoreContext';
import { StockIndicator } from '../components/StockIndicator';
import { CategoryIcon } from '../components/CategoryIcon';
import { AlertTriangle, DollarSign, Package, TrendingUp, Edit2, Save, X, Search, ChevronLeft, ChevronRight, Percent, Plus, Trash2, CheckCircle, Filter, Tag, Wallet, List, Grid, ArrowRight, ArrowLeft, AlertCircle, RefreshCw } from 'lucide-react';
import { Product } from '../types';
import { CATEGORIES } from '../constants';

export const Inventory = () => {
  const { state, dispatch } = useStore();
  
  // States for Edit Modal
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editForm, setEditForm] = useState<{
    cost: number;
    price: number;
    margin: number;
    stock: number;
    maxStock: number;
  }>({ cost: 0, price: 0, margin: 0, stock: 0, maxStock: 0 });

  // States for Add Modal
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  
  // --- BULK ADDITION STATE ---
  const [addMode, setAddMode] = useState<'single' | 'bulk'>('single');
  const [bulkStep, setBulkStep] = useState<'input' | 'config'>('input');
  const [bulkInputText, setBulkInputText] = useState('');
  const [bulkItems, setBulkItems] = useState<Array<{
    id: string; // temp id
    name: string;
    category: string;
    cost: number;
    price: number;
    margin: number;
    stock: number;
    maxStock: number;
    status: 'new' | 'update'; // Changed from duplicate to update
  }>>([]);
  
  // Pagination for Bulk Review
  const [bulkPage, setBulkPage] = useState(1);
  const bulkItemsPerPage = 20;

  // Single Item Form
  const [newProductForm, setNewProductForm] = useState({
    name: '',
    category: CATEGORIES[0] === 'All' ? CATEGORIES[1] : CATEGORIES[0],
    cost: 0,
    price: 0,
    margin: 20, // Default margin set to 20%
    stock: 0,
    maxStock: 100
  });

  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'in_stock' | 'low_stock' | 'margin_20' | 'margin_15' | 'margin_12' | 'margin_10'>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  // --- Logic for Edit Form ---
  useEffect(() => {
    if (editingProduct) {
      const cost = editingProduct.costPrice;
      const price = editingProduct.price;
      let margin = 0;
      
      // Calculate Profit Margin based on Selling Price
      if (price > 0) {
        margin = ((price - cost) / price) * 100;
      } else if (editingProduct.profitMargin) {
        margin = editingProduct.profitMargin;
      }
      
      setEditForm({
        cost,
        price,
        margin: parseFloat(margin.toFixed(2)),
        stock: editingProduct.stock,
        maxStock: editingProduct.maxStock
      });
    }
  }, [editingProduct]);

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingProduct) {
      const updatedProduct = {
        ...editingProduct,
        price: Math.ceil(editForm.price),
        costPrice: Math.ceil(editForm.cost),
        stock: editForm.stock,
        maxStock: editForm.maxStock,
        profitMargin: editForm.margin
      };

      dispatch({ type: 'UPDATE_PRODUCT', payload: updatedProduct });
      dispatch({ 
        type: 'ADD_TOAST', 
        payload: { message: `${editingProduct.name} updated successfully`, type: 'success' } 
      });
      setEditingProduct(null);
    }
  };

  const handleDeleteProduct = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    dispatch({ type: 'DELETE_PRODUCT', payload: id });
    dispatch({ type: 'ADD_TOAST', payload: { message: 'Product deleted from inventory', type: 'success' } });
    setEditingProduct(null);
  };

  // --- Logic for Single Add Form ---
  const handleNewProductSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    try {
      if (!newProductForm.name.trim()) {
          dispatch({ type: 'ADD_TOAST', payload: { message: 'Product Name is required', type: 'error' } });
          return;
      }

      const isDuplicateLocal = state.products.some(p => p.name.toLowerCase() === newProductForm.name.trim().toLowerCase());
      if (isDuplicateLocal) {
        dispatch({ type: 'ADD_TOAST', payload: { message: 'Item already exists in inventory!', type: 'error' } });
        return;
      }

      dispatch({
        type: 'ADD_PRODUCT',
        payload: {
          name: newProductForm.name,
          category: newProductForm.category,
          price: Math.ceil(Number(newProductForm.price)) || 0,
          costPrice: Math.ceil(Number(newProductForm.cost)) || 0,
          stock: Number(newProductForm.stock) || 0,
          maxStock: Number(newProductForm.maxStock) || 0,
          profitMargin: Number(newProductForm.margin) || 0
        }
      });

      dispatch({ 
          type: 'ADD_TOAST', 
          payload: { message: `${newProductForm.name} added to inventory`, type: 'success' } 
      });

      setIsAddModalOpen(false);
      setNewProductForm({
        name: '',
        category: CATEGORIES[1] || 'Tablets',
        cost: 0,
        price: 0,
        margin: 20,
        stock: 0,
        maxStock: 100
      });
    } catch (err) {
      console.error("Error adding product:", err);
      dispatch({ type: 'ADD_TOAST', payload: { message: "Failed to add product", type: 'error' } });
    }
  };

  // --- Logic for Bulk Add ---
  const handleParseBulk = () => {
    if (!bulkInputText.trim()) return;

    const lines = bulkInputText.split('\n');
    // We use a map to merge duplicates within the pasted CSV itself first
    const mergedMap: Record<string, { name: string, margin: number, stock: number, price: number }> = {};

    lines.forEach(line => {
      if (!line.trim()) return;

      // Robust splitting: Handle Tab (Excel paste) or Comma
      const delimiter = line.includes('\t') ? '\t' : ',';
      const parts = line.split(delimiter).map(s => s.trim());
      
      const name = parts[0];
      if (!name) return;

      // Helper to parse currency/percentage strings to numbers
      const parseNum = (val: string) => {
        if (!val) return 0;
        const clean = val.toString().replace(/[^0-9.]/g, '');
        return parseFloat(clean) || 0;
      };

      let margin = 0;
      let stock = 0;
      let price = 0;
      
      // Detection logic based on column count
      if (parts.length >= 4) {
        // Format: Name, Profit, Qty, Price
        margin = parseNum(parts[1]);
        stock = parseNum(parts[2]);
        price = Math.ceil(parseNum(parts[3])); // ROUND UP
      } 
      else if (parts.length === 3) {
        // Format: Name, Profit, Price (Qty defaults to 0)
        margin = parseNum(parts[1]);
        price = Math.ceil(parseNum(parts[2])); // ROUND UP
      }
      else if (parts.length === 2) {
         // Format: Name, Price
         price = Math.ceil(parseNum(parts[1])); // ROUND UP
      }

      const key = name.toLowerCase();
      
      if (mergedMap[key]) {
         // Merge duplicates: Sum Quantity
         mergedMap[key].stock += stock;
         // Update price/margin if new one is non-zero (last wins strategy for updates)
         if (price > 0) mergedMap[key].price = price;
         if (margin > 0) mergedMap[key].margin = margin;
      } else {
         mergedMap[key] = { name, margin, stock, price };
      }
    });

    // Pre-fetch a Set of lowercased existing names for O(1) lookup
    const existingNames = new Set(state.products.map(p => p.name.toLowerCase()));
    const existingMap = new Map<string, Product>();
    state.products.forEach(p => existingMap.set(p.name.toLowerCase(), p));

    // Convert merged map to array and check against DB
    const items = Object.values(mergedMap).map(item => {
      const lowerName = item.name.toLowerCase();
      const existingProduct = existingMap.get(lowerName);
      
      // Inherit logic
      let { margin, price, stock, name } = item;

      if (margin === 0 && existingProduct && existingProduct.profitMargin) {
        margin = existingProduct.profitMargin;
      } else if (margin === 0) {
        margin = 20; 
      }
      
      // Ensure price is rounded if we are taking existing product price
      const calcPrice = price > 0 ? price : (existingProduct ? Math.ceil(existingProduct.price) : 0);
      // Round Cost UP to nearest Rupee
      const cost = Math.ceil(calcPrice * (1 - (margin / 100)));

      return {
        id: Math.random().toString(36).substr(2, 9),
        name: existingProduct ? existingProduct.name : name, // Use DB name casing if exists
        category: existingProduct ? existingProduct.category : (CATEGORIES[1] || 'Tablets'),
        cost: cost,
        price: calcPrice,
        margin: margin,
        stock: stock,
        maxStock: existingProduct ? existingProduct.maxStock : 100,
        status: existingProduct ? 'update' : 'new' as 'new' | 'update'
      };
    });

    setBulkItems(items);
    setBulkPage(1); // Reset pagination
    setBulkStep('config');
  };

  const updateBulkItem = (id: string, field: string, value: any) => {
    setBulkItems(prev => prev.map(item => {
      if (item.id !== id) return item;

      const updates: any = { [field]: value };
      
      // Math Logic specific to row - ROUNDING UP
      if (field === 'cost') {
        const val = Number(value);
        const marginDecimal = item.margin / 100;
        // Price = Cost / (1 - Margin%)
        let newPrice = marginDecimal < 1 ? val / (1 - marginDecimal) : val * 1.2;
        updates.price = Math.ceil(newPrice);
      } 
      else if (field === 'price') {
        const val = Number(value);
        // Cost = Price * (1 - Margin%)
        const newCost = val * (1 - (item.margin / 100));
        updates.cost = Math.ceil(newCost);
      }
      else if (field === 'margin') {
        const val = Number(value);
        // Cost = Price * (1 - NewMargin%)
        const newCost = item.price * (1 - (val / 100));
        updates.cost = Math.ceil(newCost);
      }

      // Re-check status if name changes
      if (field === 'name') {
         const exists = state.products.some(p => p.name.toLowerCase() === String(value).toLowerCase());
         updates.status = exists ? 'update' : 'new';
      }

      return { ...item, ...updates };
    }));
  };

  const removeBulkItem = (id: string) => {
    setBulkItems(prev => prev.filter(i => i.id !== id));
  };

  const handleBulkSubmit = () => {
    const validItems = bulkItems.filter(item => item.name.trim().length > 0);
    
    if (validItems.length === 0) {
       dispatch({ type: 'ADD_TOAST', payload: { message: 'No valid items to import', type: 'error' } });
       return;
    }

    // Use the batch action for performance
    const productsToImport: Product[] = validItems.map(item => ({
        id: item.id, // Temp ID, handled by store if it's an insert
        name: item.name,
        category: item.category,
        price: Math.ceil(Number(item.price)),
        costPrice: Math.ceil(Number(item.cost)),
        stock: Number(item.stock),
        maxStock: Number(item.maxStock),
        profitMargin: Number(item.margin),
        // Note: created_at etc will be handled in reducer for new items
    }));

    dispatch({ type: 'BATCH_IMPORT_PRODUCTS', payload: productsToImport });
    
    const newCount = validItems.filter(i => i.status === 'new').length;
    const updateCount = validItems.filter(i => i.status === 'update').length;

    dispatch({ type: 'ADD_TOAST', payload: { message: `Imported ${validItems.length} items (${newCount} New, ${updateCount} Updates).`, type: 'success' } });

    setIsAddModalOpen(false);
    
    // Reset Bulk State
    setBulkInputText('');
    setBulkItems([]);
    setBulkStep('input');
  };

  // Bulk Pagination Logic
  const bulkTotalPages = Math.ceil(bulkItems.length / bulkItemsPerPage);
  const paginatedBulkItems = bulkItems.slice((bulkPage - 1) * bulkItemsPerPage, bulkPage * bulkItemsPerPage);


  // --- CALCULATION LOGIC FOR SINGLE ITEM - ROUNDING UP ---
  const handleNewCostChange = (val: number) => {
    const marginDecimal = newProductForm.margin / 100;
    let newPrice = 0;
    if (marginDecimal < 1) {
        newPrice = val / (1 - marginDecimal);
    } else {
        newPrice = val * 1.2; 
    }
    setNewProductForm({ ...newProductForm, cost: val, price: Math.ceil(newPrice) });
  };

  const handleNewPriceChange = (val: number) => {
    const newCost = val * (1 - (newProductForm.margin / 100));
    setNewProductForm({ ...newProductForm, price: val, cost: Math.ceil(newCost) });
  };

  const handleNewMarginChange = (val: number) => {
    const newCost = newProductForm.price * (1 - (val / 100));
    setNewProductForm({ ...newProductForm, margin: val, cost: Math.ceil(newCost) });
  };

  // --- Stats & Filter ---
  const stats = useMemo(() => {
    const totalStockValuation = state.products.reduce((acc, p) => acc + (p.costPrice * p.stock), 0);
    const totalPotentialRevenue = state.products.reduce((acc, p) => acc + (p.price * p.stock), 0);
    const potentialProfit = totalPotentialRevenue - totalStockValuation;
    const lowStockItems = state.products.filter(p => p.stock > 0 && (p.stock / p.maxStock) < 0.3);

    return {
      valuation: totalStockValuation, // Total Cost
      revenue: totalPotentialRevenue,   // Total Sell Price
      profit: potentialProfit,          // Expected Profit
      lowStockCount: lowStockItems.length,
      lowStockItems
    };
  }, [state.products]);

  const formatCurrency = (amount: number) => `PKR ${amount.toLocaleString()}`;

  const filteredProducts = state.products.filter(p => {
    const matchesSearch = p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.category.toLowerCase().includes(searchTerm.toLowerCase());

    if (!matchesSearch) return false;

    // Calculate the active margin for filtering
    const calculatedMargin = p.price > 0 
      ? ((p.price - p.costPrice) / p.price) * 100 
      : (p.profitMargin || 0);
    
    const roundedMargin = Math.round(calculatedMargin);

    if (filterType === 'in_stock') return p.stock > 0;
    if (filterType === 'low_stock') return p.stock > 0 && (p.stock / p.maxStock) <= 0.3;
    
    // Tag based filtering
    if (filterType === 'margin_20') return roundedMargin === 20;
    if (filterType === 'margin_15') return roundedMargin === 15;
    if (filterType === 'margin_12') return roundedMargin === 12;
    if (filterType === 'margin_10') return roundedMargin === 10;

    return true;
  });

  useEffect(() => {
    const maxPage = Math.ceil(filteredProducts.length / itemsPerPage);
    if (currentPage > maxPage && maxPage > 0) {
      setCurrentPage(maxPage);
    }
  }, [filteredProducts.length, currentPage]);

  useEffect(() => { setCurrentPage(1); }, [searchTerm, filterType]);

  const totalPages = Math.ceil(filteredProducts.length / itemsPerPage);
  const paginatedProducts = filteredProducts.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  // --- CALCULATION LOGIC FOR EDIT ITEM - ROUNDING UP ---

  const handleCostChange = (val: number) => {
    const marginDecimal = editForm.margin / 100;
    let newPrice = 0;
    if (marginDecimal < 1) {
        newPrice = val / (1 - marginDecimal);
    } else {
        newPrice = val * 1.2;
    }
    setEditForm({ ...editForm, cost: val, price: Math.ceil(newPrice) });
  };

  const handlePriceChange = (val: number) => {
    const newCost = val * (1 - (editForm.margin / 100));
    setEditForm({ ...editForm, price: val, cost: Math.ceil(newCost) });
  };

  const handleMarginChange = (val: number) => {
    const newCost = editForm.price * (1 - (val / 100));
    setEditForm({ ...editForm, margin: val, cost: Math.ceil(newCost) });
  };

  // Helper to render margin badge
  const renderMarginBadge = (margin: number) => {
    let colorClass = 'bg-gray-100 text-gray-600 border-gray-200';
    const rounded = Math.round(margin);

    if (rounded >= 20) colorClass = 'bg-emerald-100 text-emerald-700 border-emerald-200';
    else if (rounded >= 15) colorClass = 'bg-blue-100 text-blue-700 border-blue-200';
    else if (rounded >= 12) colorClass = 'bg-indigo-100 text-indigo-700 border-indigo-200';
    else if (rounded >= 10) colorClass = 'bg-orange-100 text-orange-700 border-orange-200';
    else colorClass = 'bg-red-100 text-red-700 border-red-200';

    return (
      <span className={`px-2 py-1 rounded-lg text-xs font-bold border flex items-center gap-1 w-fit ${colorClass}`}>
        <Tag size={10} /> {margin.toFixed(0)}%
      </span>
    );
  };

  return (
    <div className="flex-1 h-screen overflow-y-auto bg-background p-8 relative">
      <div className="flex justify-between items-center mb-6">
         <h2 className="text-2xl font-bold text-text-main">Inventory Management</h2>
         <button 
            onClick={() => { setIsAddModalOpen(true); setAddMode('single'); }}
            className="bg-primary hover:bg-blue-600 text-white px-4 py-2 rounded-xl flex items-center gap-2 shadow-lg shadow-blue-200 transition-colors"
         >
            <Plus size={20} />
            <span>Add New Item</span>
         </button>
      </div>

      {/* Dashboard Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        
        {/* Card 1: Total Cost Value */}
        <div className="bg-surface p-6 rounded-2xl border border-border shadow-sm flex items-center gap-4">
          <div className="p-4 bg-blue-50 text-primary rounded-xl">
            <Wallet size={24} />
          </div>
          <div>
            <p className="text-sm text-text-muted">Total Cost</p>
            <p className="text-2xl font-bold text-text-main">{formatCurrency(stats.valuation)}</p>
          </div>
        </div>

        {/* Card 2: Total Retail Value */}
        <div className="bg-surface p-6 rounded-2xl border border-border shadow-sm flex items-center gap-4">
          <div className="p-4 bg-purple-50 text-purple-600 rounded-xl">
            <Tag size={24} />
          </div>
          <div>
            <p className="text-sm text-text-muted">Total Sale Value</p>
            <p className="text-2xl font-bold text-text-main">{formatCurrency(stats.revenue)}</p>
          </div>
        </div>

        {/* Card 3: Projected Profit */}
        <div className="bg-surface p-6 rounded-2xl border border-border shadow-sm flex items-center gap-4">
          <div className="p-4 bg-emerald-50 text-secondary rounded-xl">
            <TrendingUp size={24} />
          </div>
          <div>
            <p className="text-sm text-text-muted">Est. Profit</p>
            <p className="text-2xl font-bold text-emerald-600">{formatCurrency(stats.profit)}</p>
          </div>
        </div>

        {/* Card 4: Low Stock Alerts */}
        <div className="bg-surface p-6 rounded-2xl border border-border shadow-sm flex items-center gap-4">
          <div className="p-4 bg-red-50 text-red-500 rounded-xl">
            <AlertTriangle size={24} />
          </div>
          <div>
            <p className="text-sm text-text-muted">Low Stock</p>
            <p className="text-2xl font-bold text-text-main">{stats.lowStockCount} Items</p>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-6 items-center">
         <button
           onClick={() => setFilterType('all')}
           className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors flex items-center gap-2 ${
             filterType === 'all' ? 'bg-gray-800 text-white shadow-lg shadow-gray-200' : 'bg-white border border-border text-text-muted hover:bg-gray-50'
           }`}
         >
           <Package size={16} /> All Items
         </button>
         <button
           onClick={() => setFilterType('in_stock')}
           className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors flex items-center gap-2 ${
             filterType === 'in_stock' ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-200' : 'bg-white border border-border text-text-muted hover:bg-emerald-50 hover:text-emerald-600'
           }`}
         >
           <CheckCircle size={16} /> In Stock Only
         </button>
         <button
           onClick={() => setFilterType('low_stock')}
           className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors flex items-center gap-2 ${
             filterType === 'low_stock' ? 'bg-red-500 text-white shadow-lg shadow-red-200' : 'bg-white border border-border text-text-muted hover:bg-red-50 hover:text-red-600'
           }`}
         >
           <AlertTriangle size={16} /> Low Stock
         </button>
         
         <div className="h-6 w-px bg-gray-300 mx-2"></div>

         {/* Margin Tags */}
         <button
           onClick={() => setFilterType('margin_20')}
           className={`px-3 py-2 rounded-xl text-sm font-bold transition-colors flex items-center gap-1 ${
             filterType === 'margin_20' ? 'bg-emerald-100 text-emerald-800 border border-emerald-200 ring-2 ring-emerald-500/20' : 'bg-white border border-border text-emerald-600 hover:bg-emerald-50'
           }`}
         >
           <Tag size={14} /> 20%
         </button>
         <button
           onClick={() => setFilterType('margin_15')}
           className={`px-3 py-2 rounded-xl text-sm font-bold transition-colors flex items-center gap-1 ${
             filterType === 'margin_15' ? 'bg-blue-100 text-blue-800 border border-blue-200 ring-2 ring-blue-500/20' : 'bg-white border border-border text-blue-600 hover:bg-blue-50'
           }`}
         >
           <Tag size={14} /> 15%
         </button>
         <button
           onClick={() => setFilterType('margin_12')}
           className={`px-3 py-2 rounded-xl text-sm font-bold transition-colors flex items-center gap-1 ${
             filterType === 'margin_12' ? 'bg-indigo-100 text-indigo-800 border border-indigo-200 ring-2 ring-indigo-500/20' : 'bg-white border border-border text-indigo-600 hover:bg-indigo-50'
           }`}
         >
           <Tag size={14} /> 12%
         </button>
         <button
           onClick={() => setFilterType('margin_10')}
           className={`px-3 py-2 rounded-xl text-sm font-bold transition-colors flex items-center gap-1 ${
             filterType === 'margin_10' ? 'bg-orange-100 text-orange-800 border border-orange-200 ring-2 ring-orange-500/20' : 'bg-white border border-border text-orange-600 hover:bg-orange-50'
           }`}
         >
           <Tag size={14} /> 10%
         </button>
      </div>

      {/* Search Bar */}
      <div className="flex justify-between items-center mb-4">
        <h3 className="text-lg font-semibold text-text-main flex items-center gap-2">
          <Filter size={18} className="text-text-muted"/>
          Stock List <span className="text-sm font-normal text-text-muted">({filteredProducts.length} items)</span>
        </h3>
        <div className="relative w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
          <input 
            type="text" 
            placeholder="Search inventory..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-white border border-border rounded-lg focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all text-sm"
          />
        </div>
      </div>

      {/* Full Inventory Table */}
      <div className="bg-surface rounded-2xl border border-border shadow-sm overflow-hidden flex flex-col min-h-[600px]">
        <div className="flex-1">
          <table className="w-full text-left">
            <thead className="bg-gray-50 border-b border-border">
              <tr>
                <th className="px-6 py-4 text-xs font-semibold text-text-muted uppercase">Product</th>
                <th className="px-6 py-4 text-xs font-semibold text-text-muted uppercase">Cost</th>
                <th className="px-6 py-4 text-xs font-semibold text-text-muted uppercase">Sell</th>
                <th className="px-6 py-4 text-xs font-semibold text-text-muted uppercase">Margin Tag</th>
                <th className="px-6 py-4 text-xs font-semibold text-text-muted uppercase">Stock Level</th>
                <th className="px-6 py-4 text-xs font-semibold text-text-muted uppercase">Total Value</th>
                <th className="px-6 py-4 text-xs font-semibold text-text-muted uppercase">Total Profit</th>
                <th className="px-6 py-4 text-xs font-semibold text-text-muted uppercase text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {paginatedProducts.length > 0 ? (
                paginatedProducts.map((product) => {
                  const profit = product.price - product.costPrice;
                  // Margin Calculation: (Profit / Selling Price) * 100
                  // Fallback to product.profitMargin if calculated margin is invalid (e.g. price 0)
                  const calculatedMargin = product.price > 0 
                      ? ((profit / product.price) * 100)
                      : (product.profitMargin || 0);

                  const totalValue = product.costPrice * product.stock;
                  const totalProfitValue = profit * product.stock;
                  
                  return (
                    <tr key={product.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-lg bg-gray-50 flex items-center justify-center text-primary/60">
                             <CategoryIcon category={product.category} size={20} />
                          </div>
                          <div>
                            <p className="font-medium text-text-main">{product.name}</p>
                            <p className="text-xs text-text-muted">{product.category}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-text-muted font-medium">
                        {product.costPrice.toLocaleString()}
                      </td>
                      <td className="px-6 py-4 text-text-main font-medium">
                        {product.price.toLocaleString()}
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex flex-col gap-1">
                          {renderMarginBadge(calculatedMargin)}
                          <span className={`text-[10px] ${profit >= 0 ? 'text-green-600' : 'text-red-500'} font-medium ml-1`}>
                             {profit >= 0 ? '+' : ''}{profit.toLocaleString()} PKR
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-4 w-48">
                        <div className="flex justify-between text-xs mb-1">
                          <span className={`font-medium ${product.stock === 0 ? 'text-red-600' : 'text-text-main'}`}>
                            {product.stock}
                          </span>
                          <span className="text-text-muted">/ {product.maxStock}</span>
                        </div>
                        <StockIndicator current={product.stock} max={product.maxStock} />
                      </td>
                      <td className="px-6 py-4 font-bold text-text-main">
                        {totalValue.toLocaleString()}
                      </td>
                      <td className={`px-6 py-4 font-bold ${totalProfitValue >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                        {totalProfitValue.toLocaleString()}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button 
                            onClick={(e) => { e.stopPropagation(); setEditingProduct(product); }}
                            className="p-2 hover:bg-gray-200 rounded-full text-text-muted hover:text-primary transition-colors"
                            title="Edit Product"
                          >
                            <Edit2 size={16} />
                          </button>
                          <button 
                            onClick={(e) => handleDeleteProduct(product.id, e)}
                            className="p-2 hover:bg-red-50 rounded-full text-text-muted hover:text-red-500 transition-colors"
                            title="Delete Product"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={8} className="text-center py-12 text-text-muted">
                    <div className="flex flex-col items-center justify-center">
                       <Package size={48} className="opacity-20 mb-4"/>
                       <p className="font-medium text-lg">No products found.</p>
                       <p className="text-sm opacity-70 mt-1">Try adjusting your search or filters</p>
                       {filterType !== 'all' && (
                         <button 
                           onClick={() => setFilterType('all')}
                           className="mt-4 text-primary hover:underline"
                         >
                           Clear all filters
                         </button>
                       )}
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Controls */}
        <div className="px-6 py-4 border-t border-border bg-gray-50 flex items-center justify-between">
           <div className="text-sm text-text-muted">
              Showing {Math.min((currentPage - 1) * itemsPerPage + 1, filteredProducts.length)} to {Math.min(currentPage * itemsPerPage, filteredProducts.length)} of {filteredProducts.length} results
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
                Page {currentPage} of {totalPages || 1}
              </span>
              <button 
                onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                disabled={currentPage === totalPages || totalPages === 0}
                className="p-2 rounded-lg bg-white border border-gray-200 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-100 transition-colors text-text-main"
              >
                <ChevronRight size={18} />
              </button>
           </div>
        </div>
      </div>

      {/* ADD NEW PRODUCT MODAL */}
      {isAddModalOpen && (
        <div className="fixed inset-0 bg-black/20 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className={`bg-white rounded-2xl shadow-2xl w-full ${addMode === 'bulk' && bulkStep === 'config' ? 'max-w-6xl' : 'max-w-lg'} overflow-hidden animate-[scaleIn_0.2s_ease-out] border border-white/20 transition-all duration-300`}>
             
             {/* Modal Header & Tabs */}
             <div className="border-b border-gray-100 bg-white">
               <div className="px-6 py-4 flex justify-between items-center">
                  <h3 className="font-bold text-lg text-text-main">Add New Items</h3>
                  <button 
                    onClick={() => setIsAddModalOpen(false)}
                    className="p-1 hover:bg-gray-100 rounded-full text-gray-500 transition-colors"
                  >
                    <X size={20} />
                  </button>
               </div>
               
               {/* Tabs */}
               <div className="flex px-6 gap-6">
                  <button 
                     onClick={() => setAddMode('single')}
                     className={`pb-3 text-sm font-medium flex items-center gap-2 border-b-2 transition-colors ${addMode === 'single' ? 'border-primary text-primary' : 'border-transparent text-text-muted hover:text-text-main'}`}
                  >
                     <Grid size={16} /> Single Item
                  </button>
                  <button 
                     onClick={() => { setAddMode('bulk'); setBulkStep('input'); }}
                     className={`pb-3 text-sm font-medium flex items-center gap-2 border-b-2 transition-colors ${addMode === 'bulk' ? 'border-primary text-primary' : 'border-transparent text-text-muted hover:text-text-main'}`}
                  >
                     <List size={16} /> Bulk Import
                  </button>
               </div>
             </div>

             {/* SINGLE ITEM FORM */}
             {addMode === 'single' && (
               <form onSubmit={handleNewProductSubmit} className="p-6 space-y-4 bg-white max-h-[80vh] overflow-y-auto">
                 <div>
                    <label className="block text-xs font-bold text-text-muted uppercase mb-1">Product Name</label>
                    <input 
                      type="text" 
                      placeholder="e.g. Panadol Extra"
                      value={newProductForm.name}
                      onChange={(e) => setNewProductForm({...newProductForm, name: e.target.value})}
                      className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none text-text-main"
                      autoFocus
                    />
                 </div>

                 <div>
                    <label className="block text-xs font-bold text-text-muted uppercase mb-1">Category</label>
                    <select 
                      value={newProductForm.category}
                      onChange={(e) => setNewProductForm({...newProductForm, category: e.target.value})}
                      className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none text-text-main"
                    >
                      {CATEGORIES.filter(c => c !== 'All').map(cat => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                 </div>

                 <div className="grid grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-text-muted uppercase mb-1">Profit (%)</label>
                    <div className="relative">
                      <input 
                        type="number" 
                        step="0.1"
                        placeholder="0"
                        onFocus={(e) => e.target.select()}
                        value={newProductForm.margin}
                        onChange={(e) => handleNewMarginChange(Number(e.target.value))}
                        className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none text-emerald-600 font-bold"
                      />
                      <Percent size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-text-muted uppercase mb-1">Sell Price</label>
                    <input 
                      type="number" 
                      min="0"
                      placeholder="0"
                      onFocus={(e) => e.target.select()}
                      value={newProductForm.price}
                      onChange={(e) => handleNewPriceChange(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none text-text-main font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-text-muted uppercase mb-1">Auto Cost</label>
                    <input 
                      type="number" 
                      min="0"
                      placeholder="0"
                      onFocus={(e) => e.target.select()}
                      value={newProductForm.cost}
                      onChange={(e) => handleNewCostChange(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none text-text-muted font-medium"
                    />
                  </div>
                </div>

                <div className="p-3 bg-blue-50 rounded-xl border border-blue-100 flex justify-between items-center">
                   <span className="text-xs font-bold text-blue-600 uppercase">Profit per Unit</span>
                   <p className="text-lg font-bold text-blue-800">PKR {(newProductForm.price - newProductForm.cost).toLocaleString()}</p>
                </div>

                <div className="grid grid-cols-2 gap-4 border-t border-gray-100 pt-4">
                   <div>
                    <label className="block text-xs font-bold text-text-muted uppercase mb-1">Initial Stock</label>
                    <input 
                      type="number" 
                      placeholder="0"
                      onFocus={(e) => e.target.select()}
                      value={newProductForm.stock}
                      onChange={(e) => setNewProductForm({ ...newProductForm, stock: e.target.value === '' ? 0 : Number(e.target.value) })}
                      className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none bg-white text-text-main"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-text-muted uppercase mb-1">Max Stock Level</label>
                    <input 
                      type="number" 
                      placeholder="0"
                      onFocus={(e) => e.target.select()}
                      value={newProductForm.maxStock}
                      onChange={(e) => setNewProductForm({ ...newProductForm, maxStock: e.target.value === '' ? 0 : Number(e.target.value) })}
                      className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-white text-text-main"
                    />
                  </div>
                </div>

                <button 
                  type="submit"
                  className="w-full bg-primary hover:bg-blue-600 text-white font-bold py-3.5 rounded-xl flex items-center justify-center gap-2 transition-all shadow-lg shadow-blue-200 mt-2"
                >
                  <Plus size={18} />
                  Add Item to Inventory
                </button>
              </form>
             )}

             {/* BULK IMPORT - STEP 1 (INPUT) */}
             {addMode === 'bulk' && bulkStep === 'input' && (
               <div className="p-6 space-y-4">
                  <div className="bg-blue-50 border border-blue-100 rounded-xl p-4 text-sm text-blue-800 mb-4">
                    <strong>CSV Import:</strong> Paste your list below (Comma or Tab separated).<br/>
                    <span className="font-mono bg-blue-100 px-1 rounded">Item Name, Profit %, Quantity, Sell Price</span>
                  </div>
                  
                  <textarea 
                    className="w-full h-48 p-4 border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none font-mono text-sm resize-none text-gray-600 bg-white"
                    placeholder={`Panadol, 20, 50, 500\nDisprin, 15, 100, 10\nBrufen Syrup, 25, 12, 150`}
                    value={bulkInputText}
                    onChange={(e) => setBulkInputText(e.target.value)}
                    autoFocus
                  />

                  <div className="flex justify-end">
                     <button 
                        onClick={handleParseBulk}
                        disabled={!bulkInputText.trim()}
                        className="bg-primary hover:bg-blue-600 disabled:bg-gray-300 disabled:cursor-not-allowed text-white font-bold py-3 px-8 rounded-xl flex items-center gap-2 transition-all"
                     >
                        Next: Review & Add <ArrowRight size={18} />
                     </button>
                  </div>
               </div>
             )}

             {/* BULK IMPORT - STEP 2 (CONFIG) */}
             {addMode === 'bulk' && bulkStep === 'config' && (
               <div className="flex flex-col h-[70vh]">
                  <div className="p-6 bg-gray-50 border-b border-gray-200 flex justify-between items-center shrink-0">
                     <div>
                       <h4 className="font-bold text-text-main">Configure Items</h4>
                       <p className="text-xs text-text-muted">
                        {bulkItems.length} items parsed. 
                        <span className="text-emerald-600 font-medium ml-1">
                            {bulkItems.filter(i => i.status === 'new').length} New
                        </span>, 
                        <span className="text-blue-600 font-medium ml-1">
                            {bulkItems.filter(i => i.status === 'update').length} Updates
                        </span>
                       </p>
                     </div>
                     <button 
                       onClick={() => setBulkStep('input')}
                       className="text-sm text-primary hover:underline flex items-center gap-1"
                     >
                       <ArrowLeft size={14} /> Back to Input
                     </button>
                  </div>

                  <div className="flex-1 overflow-auto p-6">
                    <table className="w-full text-left border-collapse">
                       <thead className="sticky top-0 bg-white shadow-sm z-10">
                          <tr className="text-xs font-bold text-text-muted uppercase border-b border-gray-200">
                             <th className="px-3 py-3 w-10">#</th>
                             <th className="px-3 py-3 min-w-[150px]">Item Name</th>
                             <th className="px-3 py-3 min-w-[120px]">Category</th>
                             <th className="px-3 py-3 w-24 text-center">Profit %</th>
                             <th className="px-3 py-3 w-24 text-center">Cost</th>
                             <th className="px-3 py-3 w-24 text-center">Price</th>
                             <th className="px-3 py-3 w-20 text-center">Stock (Qty)</th>
                             <th className="px-3 py-3 w-24 text-center">Total Value</th>
                             <th className="px-3 py-3 w-10"></th>
                          </tr>
                       </thead>
                       <tbody className="divide-y divide-gray-100">
                          {paginatedBulkItems.map((item, idx) => (
                             <tr key={item.id} className={item.status === 'update' ? 'bg-blue-50/50' : 'hover:bg-gray-50'}>
                                <td className="px-3 py-2 text-xs text-text-muted">{(bulkPage - 1) * bulkItemsPerPage + idx + 1}</td>
                                <td className="px-3 py-2 relative group">
                                   <input 
                                     type="text" 
                                     value={item.name}
                                     onChange={(e) => updateBulkItem(item.id, 'name', e.target.value)}
                                     className="w-full bg-transparent border-b border-transparent focus:border-primary outline-none text-sm font-medium"
                                   />
                                   {item.status === 'update' && (
                                      <div className="absolute right-0 top-1/2 -translate-y-1/2 text-blue-600 text-xs font-bold flex items-center gap-1 bg-white px-1.5 py-0.5 rounded border border-blue-100 shadow-sm z-10 pointer-events-none">
                                        <RefreshCw size={12} /> Update
                                      </div>
                                   )}
                                </td>
                                <td className="px-3 py-2">
                                  <select 
                                    value={item.category}
                                    onChange={(e) => updateBulkItem(item.id, 'category', e.target.value)}
                                    className="w-full bg-transparent text-sm outline-none cursor-pointer"
                                  >
                                    {CATEGORIES.filter(c => c !== 'All').map(cat => (
                                      <option key={cat} value={cat}>{cat}</option>
                                    ))}
                                  </select>
                                </td>
                                <td className="px-3 py-2">
                                   <input 
                                     type="number"
                                     step="0.1"
                                     value={item.margin}
                                     onChange={(e) => updateBulkItem(item.id, 'margin', e.target.value)}
                                     onFocus={(e) => e.target.select()}
                                     className="w-full text-center text-emerald-600 font-bold bg-emerald-50/50 rounded border border-emerald-100 text-sm py-1 focus:ring-2 focus:ring-emerald-500/20 outline-none"
                                   />
                                </td>
                                <td className="px-3 py-2">
                                   <input 
                                     type="number"
                                     value={item.cost}
                                     onChange={(e) => updateBulkItem(item.id, 'cost', e.target.value)}
                                     onFocus={(e) => e.target.select()}
                                     className="w-full text-center bg-gray-50/50 rounded border border-gray-200 text-sm py-1 focus:ring-2 focus:ring-primary/20 outline-none text-text-muted"
                                   />
                                </td>
                                <td className="px-3 py-2">
                                   <input 
                                     type="number"
                                     value={item.price}
                                     onChange={(e) => updateBulkItem(item.id, 'price', e.target.value)}
                                     onFocus={(e) => e.target.select()}
                                     className="w-full text-center bg-white rounded border border-gray-300 text-sm py-1 font-bold text-text-main focus:ring-2 focus:ring-primary/20 outline-none"
                                   />
                                </td>
                                <td className="px-3 py-2">
                                   <input 
                                     type="number"
                                     value={item.stock}
                                     onChange={(e) => updateBulkItem(item.id, 'stock', e.target.value)}
                                     onFocus={(e) => e.target.select()}
                                     className="w-full text-center bg-white rounded border border-gray-200 text-sm py-1 focus:ring-2 focus:ring-primary/20 outline-none"
                                   />
                                </td>
                                <td className="px-3 py-2 text-center font-medium text-gray-600">
                                   {(item.price * item.stock).toLocaleString()}
                                </td>
                                <td className="px-3 py-2 text-center">
                                   <button 
                                     onClick={() => removeBulkItem(item.id)}
                                     className="text-gray-400 hover:text-red-500 transition-colors"
                                   >
                                     <X size={16} />
                                   </button>
                                </td>
                             </tr>
                          ))}
                       </tbody>
                    </table>
                  </div>

                  {/* Pagination & Action Footer */}
                  <div className="p-4 bg-white border-t border-gray-200 flex justify-between items-center shrink-0">
                     <div className="flex items-center gap-2">
                        <button 
                          onClick={() => setBulkPage(p => Math.max(1, p - 1))}
                          disabled={bulkPage === 1}
                          className="p-2 rounded border border-gray-300 hover:bg-gray-100 disabled:opacity-50"
                        >
                          <ChevronLeft size={16}/>
                        </button>
                        <span className="text-sm font-medium text-text-muted">
                          Page {bulkPage} of {bulkTotalPages || 1}
                        </span>
                        <button 
                          onClick={() => setBulkPage(p => Math.min(bulkTotalPages, p + 1))}
                          disabled={bulkPage === bulkTotalPages || bulkTotalPages === 0}
                          className="p-2 rounded border border-gray-300 hover:bg-gray-100 disabled:opacity-50"
                        >
                          <ChevronRight size={16}/>
                        </button>
                     </div>

                     <div className="flex items-center gap-4">
                        <div className="text-xs text-text-muted hidden sm:block">
                           *Duplicates merged. Updates stock for existing.
                        </div>
                        <button 
                           onClick={handleBulkSubmit}
                           disabled={bulkItems.length === 0}
                           className="bg-primary hover:bg-blue-600 text-white font-bold py-3 px-8 rounded-xl flex items-center gap-2 transition-all shadow-lg shadow-blue-200 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                           <CheckCircle size={18} />
                           Import {bulkItems.length} Items
                        </button>
                     </div>
                  </div>
               </div>
             )}

          </div>
        </div>
      )}

      {/* EDIT EXISTING PRODUCT MODAL */}
      {editingProduct && (
        <div className="fixed inset-0 bg-black/20 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden animate-[scaleIn_0.2s_ease-out] border border-white/20">
            <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-white">
              <h3 className="font-bold text-lg text-text-main">Edit Product</h3>
              <button 
                onClick={() => setEditingProduct(null)}
                className="p-1 hover:bg-gray-100 rounded-full text-gray-500 transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="p-6 space-y-6 bg-white">
              <div className="flex items-center gap-4 bg-gray-50 p-4 rounded-xl border border-gray-100">
                <div className="w-16 h-16 rounded-xl bg-white flex items-center justify-center text-primary/70">
                  <CategoryIcon category={editingProduct.category} size={32} />
                </div>
                <div>
                  <h4 className="font-bold text-text-main text-lg">{editingProduct.name}</h4>
                  <p className="text-sm text-text-muted">{editingProduct.category}</p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-text-muted uppercase mb-1">Profit (%)</label>
                  <div className="relative">
                    <input 
                      type="number" 
                      step="0.1"
                      onFocus={(e) => e.target.select()}
                      value={editForm.margin}
                      onChange={(e) => handleMarginChange(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none text-emerald-600 font-bold"
                    />
                    <Percent size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  </div>
                </div>
                
                <div>
                  <label className="block text-xs font-bold text-text-muted uppercase mb-1">Sell Price</label>
                  <input 
                    type="number" 
                    required
                    min="0"
                    onFocus={(e) => e.target.select()}
                    value={editForm.price}
                    onChange={(e) => handlePriceChange(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none text-text-main font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-text-muted uppercase mb-1">Auto Cost (PKR)</label>
                  <div className="relative">
                    <input 
                      type="number" 
                      required
                      min="0"
                      onFocus={(e) => e.target.select()}
                      value={editForm.cost}
                      onChange={(e) => handleCostChange(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none text-text-muted font-medium"
                    />
                  </div>
                </div>
              </div>

              <div className="p-4 bg-blue-50 rounded-xl border border-blue-100 flex justify-between items-center">
                 <div>
                   <span className="text-xs font-bold text-blue-600 uppercase">Profit per Unit</span>
                   <p className="text-lg font-bold text-blue-800">PKR {(editForm.price - editForm.cost).toLocaleString()}</p>
                 </div>
                 <div className="text-right">
                    <span className="text-xs font-bold text-blue-600 uppercase">Total Stock Value</span>
                    <p className="text-lg font-bold text-blue-800">PKR {(editForm.stock * editForm.cost).toLocaleString()}</p>
                 </div>
              </div>

              <div className="grid grid-cols-2 gap-4 border-t border-gray-100 pt-4">
                 <div>
                  <label className="block text-xs font-bold text-text-muted uppercase mb-1">Current Stock</label>
                  <input 
                    type="number" 
                    required
                    min="0"
                    onFocus={(e) => e.target.select()}
                    value={editForm.stock}
                    onChange={(e) => setEditForm({ ...editForm, stock: Number(e.target.value) })}
                    className={`w-full px-3 py-2 border border-gray-200 rounded-lg focus:ring-2 outline-none bg-white text-text-main ${editForm.stock === 0 ? 'border-red-300 text-red-600' : 'focus:border-primary focus:ring-primary/20'}`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-text-muted uppercase mb-1">Max Stock Level</label>
                  <input 
                    type="number" 
                    required
                    min="1"
                    onFocus={(e) => e.target.select()}
                    value={editForm.maxStock}
                    onChange={(e) => setEditForm({ ...editForm, maxStock: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-white text-text-main"
                  />
                </div>
              </div>

              <div className="flex gap-3 mt-2">
                <button
                  type="button"
                  onClick={(e) => handleDeleteProduct(editingProduct.id, e)}
                  className="flex-1 bg-red-50 text-red-600 hover:bg-red-100 font-bold py-3.5 rounded-xl flex items-center justify-center gap-2 transition-colors"
                >
                  <Trash2 size={18} />
                  Delete Item
                </button>
                <button 
                  type="submit" 
                  className="flex-[2] bg-primary hover:bg-blue-600 text-white font-bold py-3.5 rounded-xl flex items-center justify-center gap-2 transition-all shadow-lg shadow-blue-200"
                >
                  <Save size={18} />
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
