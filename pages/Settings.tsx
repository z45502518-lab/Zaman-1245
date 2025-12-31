import React, { useState } from 'react';
import { Settings as SettingsIcon, Database, Bell, Shield, Printer, Key, Save, FileText, CheckSquare, Download, Upload, Trash2, RefreshCw, AlertTriangle, FileX, Eraser, PackageX, CalendarX, Percent, AlertCircle, Activity, CheckCircle, XCircle, PenTool } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { Financial } from '../utils/math';

interface SectionProps {
  title: string;
  icon: any;
  children: React.ReactNode;
}

const Section: React.FC<SectionProps> = ({ title, icon: Icon, children }) => (
  <div className="bg-surface rounded-2xl border border-border p-6 mb-6">
    <div className="flex items-center gap-3 mb-6">
      <div className="p-2 bg-blue-50 rounded-lg text-primary">
        <Icon size={20} />
      </div>
      <h3 className="text-lg font-semibold text-text-main">{title}</h3>
    </div>
    {children}
  </div>
);

export const Settings = () => {
  const { state, dispatch } = useStore();
  const [adminPin, setAdminPin] = useState(state.security.adminPin);
  const [staffPin, setStaffPin] = useState(state.security.staffPin);
  
  const [scanResult, setScanResult] = useState<{
    run: boolean;
    errors: Array<{ id: string; expected: number; found: number }>;
    totalScanned: number;
    totalValue: number;
  } | null>(null);

  const [confirmConfig, setConfirmConfig] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    action: () => void;
    isDanger: boolean;
  }>({
    isOpen: false,
    title: '',
    message: '',
    action: () => {},
    isDanger: true
  });

  const triggerConfirm = (title: string, message: string, action: () => void, isDanger = true) => {
    setConfirmConfig({ isOpen: true, title, message, action, isDanger });
  };

  const handleConfirm = () => {
    confirmConfig.action();
    setConfirmConfig({ ...confirmConfig, isOpen: false });
  };

  const handleSaveSecurity = () => {
    if (adminPin.length === 4 && staffPin.length === 4) {
      dispatch({
        type: 'UPDATE_SECURITY',
        payload: { adminPin, staffPin }
      });
      dispatch({ type: 'ADD_TOAST', payload: { message: 'Security keys updated successfully', type: 'success' } });
    } else {
      dispatch({ type: 'ADD_TOAST', payload: { message: 'Keys must be 4 digits', type: 'error' } });
    }
  };

  const handlePolicyToggle = (key: keyof typeof state.preferences) => {
     const newPreferences = {
       ...state.preferences,
       [key]: !state.preferences[key]
     };
     dispatch({ type: 'UPDATE_PREFERENCES', payload: newPreferences });
     dispatch({ type: 'ADD_TOAST', payload: { message: 'Shop policies updated', type: 'success' } });
  };

  const handleBackup = () => {
    const data = {
      products: state.products,
      orders: state.orders,
      purchases: state.purchases,
      ledger: state.ledger,
      // Ensure we export using the key the server expects for standard restoration
      notebook_entries: state.notebook,
      security: state.security,
      preferences: state.preferences,
      backupDate: new Date().toISOString(),
      version: '1.2'
    };
    
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `DanialPOS_Backup_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    dispatch({ type: 'ADD_TOAST', payload: { message: 'Database backup downloaded', type: 'success' } });
  };

  const handleRestore = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileInput = e.target;
    const file = fileInput.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (loadEvent) => {
      try {
        const json = loadEvent.target?.result as string;
        const data = JSON.parse(json);
        
        // --- 1. Validation & Sanitization ---
        // Ensure critical arrays exist
        const sanitizedOrders = (data.orders || []).map((o: any) => ({
          ...o,
          amountPaid: Number(o.amountPaid) || 0,
          total: Number(o.total) || 0,
          items: (o.items || []).map((i: any) => ({
            ...i,
            costPrice: Number(i.costPrice) || 0,
            price: Number(i.price) || 0,
            qty: Number(i.qty) || 0,
            saleType: i.saleType || 'unit' // Default to unit if missing to prevent skips
          }))
        }));

        const sanitizedPurchases = (data.purchases || []).map((p: any) => ({
            ...p,
            totalCost: Number(p.totalCost) || 0,
            quantity: Number(p.quantity) || 0,
            // Preserve grouping logic
            invoiceId: p.invoiceId || p.id 
        }));

        const sanitizedProducts = (data.products || []).map((p: any) => ({
            ...p,
            price: Number(p.price) || 0,
            costPrice: Number(p.costPrice) || 0,
            stock: Number(p.stock) || 0
        }));

        const statsMsg = `
          File Analysis:
          - ${sanitizedOrders.length} Sales Transactions
          - ${sanitizedPurchases.length} Purchase Records
          - ${sanitizedProducts.length} Inventory Items
          - ${data.ledger?.length || 0} Ledger Entries
          
          This will OVERWRITE your current database. Proceed?
        `;

        triggerConfirm('Confirm Full Restore', statsMsg, async () => {
           // Prepare final payload
           const payload = {
             ...data,
             products: sanitizedProducts,
             orders: sanitizedOrders,
             purchases: sanitizedPurchases,
             // Ensure legacy support for notebook key
             notebook_entries: data.notebook_entries || data.notebook || []
           };

           dispatch({ type: 'ADD_TOAST', payload: { message: 'Restoring data...', type: 'info' } });
           
           try {
             // 2. Direct Write to DB API
             const res = await fetch('/api/db', {
               method: 'POST',
               headers: { 'Content-Type': 'application/json' },
               body: JSON.stringify(payload)
             });
             
             if(!res.ok) throw new Error('Server write failed');

             // 3. Sync Client State immediately to refresh Dashboard
             dispatch({ type: 'SYNC_WITH_SERVER', payload: payload });
             dispatch({ type: 'ADD_TOAST', payload: { message: 'Restore Successful. Dashboard updated.', type: 'success' } });
             
           } catch(err) {
             console.error(err);
             dispatch({ type: 'ADD_TOAST', payload: { message: 'Restore failed. Check console.', type: 'error' } });
           }
        }, true);

      } catch (err) {
        dispatch({ type: 'ADD_TOAST', payload: { message: 'Invalid Backup File format', type: 'error' } });
      }
      
      // Reset input
      if(fileInput) fileInput.value = '';
    };
    reader.readAsText(file);
  };

  const handleRecalculateStats = () => {
    triggerConfirm(
      'Recalculate All Statistics?',
      'This will scan all transactions on the server, fix payment statuses, and ensure Net Receivable numbers are accurate. This fixes "stale" data issues.',
      async () => {
         dispatch({ type: 'ADD_TOAST', payload: { message: 'Recalculating...', type: 'info' } });
         try {
            const response = await fetch('/api/recalculate', { method: 'POST' });
            if (!response.ok) throw new Error('Recalc failed');
            
            const freshData = await response.json();
            dispatch({ type: 'SYNC_WITH_SERVER', payload: freshData });
            dispatch({ type: 'ADD_TOAST', payload: { message: 'Statistics updated successfully.', type: 'success' } });
         } catch (error) {
            dispatch({ type: 'ADD_TOAST', payload: { message: 'Failed to recalculate.', type: 'error' } });
         }
      },
      false
    );
  };

  const handleFixPendingMath = () => {
    triggerConfirm(
      'Reset Pending Transactions?',
      'This will force all "Pending" transactions to have 0 Amount Paid. This fixes the Net Receivable error where pending items were counting as paid.',
      async () => {
         dispatch({ type: 'ADD_TOAST', payload: { message: 'Applying fix...', type: 'info' } });
         try {
            const response = await fetch('/api/debug/reset-pending-math', { method: 'POST' });
            if (!response.ok) throw new Error('Fix failed');
            
            const result = await response.json();
            dispatch({ type: 'SYNC_WITH_SERVER', payload: result.data });
            dispatch({ type: 'ADD_TOAST', payload: { message: `Fixed ${result.fixedCount} pending records.`, type: 'success' } });
         } catch (error) {
            dispatch({ type: 'ADD_TOAST', payload: { message: 'Failed to apply fix.', type: 'error' } });
         }
      },
      true
    );
  };

  const runIntegrityCheck = () => {
    const errors: Array<{ id: string; expected: number; found: number }> = [];
    let totalValue = 0;
    
    state.orders.forEach(order => {
      const check = Financial.validateOrder(order);
      if (!check.isValid) {
        errors.push({
          id: order.id,
          expected: check.calculatedTotal,
          found: order.total
        });
      }
      totalValue += order.total;
    });

    setScanResult({
      run: true,
      errors,
      totalScanned: state.orders.length,
      totalValue
    });

    if (errors.length === 0) {
      dispatch({ type: 'ADD_TOAST', payload: { message: `Scan Complete: All ${state.orders.length} orders are mathematically correct.`, type: 'success' } });
    } else {
      dispatch({ type: 'ADD_TOAST', payload: { message: `Warning: Found ${errors.length} calculation mismatches.`, type: 'error' } });
    }
  };

  const handleBatchRecalculate = () => {
    triggerConfirm(
      'Recalculate All Costs & Round Prices?',
      'This will round up all Selling Prices to the nearest Rupee and recalculate Cost Prices based on Profit Margin.',
      () => {
        const updatedProducts = state.products.map(p => {
          const margin = p.profitMargin || 0;
          const profitPercentage = margin / 100;
          const newSellingPrice = Math.ceil(p.price);
          const newCostPrice = Math.ceil(newSellingPrice * (1 - profitPercentage));
          return { ...p, price: newSellingPrice, costPrice: newCostPrice };
        });
        dispatch({ type: 'BATCH_UPDATE_PRODUCTS', payload: updatedProducts });
        dispatch({ type: 'ADD_TOAST', payload: { message: `Updated costs for ${updatedProducts.length} items.`, type: 'success' } });
      },
      false
    );
  };

  const handleClearSales = () => {
    triggerConfirm(
      'Clear All Sales History?',
      'This will delete ALL Orders and Revenue data. Sales-related ledger entries will be removed. Inventory stock levels will NOT be reverted.',
      () => {
        dispatch({ type: 'CLEAR_SALES' });
        dispatch({ type: 'ADD_TOAST', payload: { message: 'All sales history cleared.', type: 'success' } });
      }
    );
  };

  const handleResetProductValues = () => {
    triggerConfirm(
      'Reset Inventory Values?',
      'This will set Stock, Price, Cost, and Profit Margin to ZERO for ALL items. Product names will remain.',
      () => {
        dispatch({ type: 'RESET_PRODUCT_VALUES' });
        dispatch({ type: 'ADD_TOAST', payload: { message: 'All product values reset to zero.', type: 'success' } });
      }
    );
  };

  const handleDeleteAllProducts = () => {
    triggerConfirm(
      'Delete All Products?',
      'CRITICAL: This will DELETE ALL PRODUCTS from the inventory database. You will have an empty product list.',
      () => {
        dispatch({ type: 'DELETE_ALL_PRODUCTS' });
        dispatch({ type: 'ADD_TOAST', payload: { message: 'All products deleted.', type: 'success' } });
      }
    );
  };

  const handleDeleteRecentProducts = () => {
    triggerConfirm(
      'Delete Recent Items?',
      'This will delete ALL items added in the last 24 HOURS. Useful for undoing a recent bulk import.',
      () => {
        dispatch({ type: 'DELETE_RECENT_PRODUCTS' });
        dispatch({ type: 'ADD_TOAST', payload: { message: 'Recently added items deleted.', type: 'success' } });
      }
    );
  };
  
  const handleResetProfitMargins = () => {
    triggerConfirm(
      'Reset Profit Margins?',
      'This will reset Profit Margins for all items to 0%. Other values (Price, Cost, Stock) will remain unchanged.',
      () => {
        dispatch({ type: 'RESET_PROFIT_MARGINS' });
        dispatch({ type: 'ADD_TOAST', payload: { message: 'Profit margins reset to 0.', type: 'success' } });
      },
      false
    );
  };

  const handleFactoryReset = () => {
    triggerConfirm(
      'Factory Reset Application?',
      'WARNING: This will wipe EVERYTHING (Products, Sales, Settings, Users). The application will return to its initial blank state.',
      () => {
        dispatch({ type: 'FACTORY_RESET' });
        dispatch({ type: 'ADD_TOAST', payload: { message: 'Factory reset complete.', type: 'success' } });
      }
    );
  };

  const handleGlobalRefresh = () => {
    window.location.reload();
  };

  return (
    <div className="flex-1 h-screen overflow-y-auto bg-background p-8 relative">
      
      {confirmConfig.isOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-[fadeIn_0.2s]">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-gray-100 transform scale-100 animate-[scaleIn_0.2s]">
            <div className={`w-12 h-12 rounded-full flex items-center justify-center mb-4 ${confirmConfig.isDanger ? 'bg-red-100 text-red-600' : 'bg-blue-100 text-primary'}`}>
              {confirmConfig.isDanger ? <AlertTriangle size={24} /> : <AlertCircle size={24} />}
            </div>
            <h3 className="text-xl font-bold text-gray-900 mb-2">{confirmConfig.title}</h3>
            <p className="text-gray-500 mb-8 leading-relaxed whitespace-pre-line">{confirmConfig.message}</p>
            <div className="flex gap-3">
              <button 
                onClick={() => setConfirmConfig({...confirmConfig, isOpen: false})}
                className="flex-1 px-4 py-3 rounded-xl border border-gray-200 text-gray-700 font-medium hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button 
                onClick={handleConfirm}
                className={`flex-1 px-4 py-3 rounded-xl font-bold text-white shadow-lg transition-all transform active:scale-95 ${confirmConfig.isDanger ? 'bg-red-600 hover:bg-red-700 shadow-red-200' : 'bg-primary hover:bg-blue-600 shadow-blue-200'}`}
              >
                Yes, Proceed
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex justify-between items-center mb-6">
         <h2 className="text-2xl font-bold text-text-main">Settings</h2>
         <button 
            onClick={handleGlobalRefresh}
            className="bg-white border border-gray-300 text-text-main hover:bg-gray-50 px-4 py-2 rounded-xl flex items-center gap-2 shadow-sm transition-colors"
         >
            <RefreshCw size={18} />
            <span>Refresh App</span>
         </button>
      </div>
      
      <div className="max-w-3xl">
        
        <Section title="System Health & Integrity" icon={Activity}>
           <div className="space-y-4">
              <p className="text-sm text-text-muted leading-relaxed">
                Tools to verify mathematical accuracy and repair inconsistent data states.
              </p>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="flex flex-col justify-between p-4 bg-gray-50 rounded-xl border border-gray-200">
                  <div className="mb-3">
                     <p className="font-bold text-text-main">Database Verification</p>
                     <p className="text-xs text-text-muted">Scans {state.orders.length} orders for calculation errors.</p>
                  </div>
                  <button 
                    onClick={runIntegrityCheck}
                    className="w-full px-4 py-2 bg-indigo-100 text-indigo-700 rounded-lg hover:bg-indigo-200 font-bold transition-colors flex items-center justify-center gap-2"
                  >
                     <Activity size={18} /> Run Scan
                  </button>
                </div>

                <div className="flex flex-col justify-between p-4 bg-orange-50 rounded-xl border border-orange-200">
                  <div className="mb-3">
                     <p className="font-bold text-orange-900">Recalculate Statistics</p>
                     <p className="text-xs text-orange-800">Rebuilds Net Receivable & Income totals from server data.</p>
                  </div>
                  <button 
                    onClick={handleRecalculateStats}
                    className="w-full px-4 py-2 bg-orange-200 text-orange-800 rounded-lg hover:bg-orange-300 font-bold transition-colors flex items-center justify-center gap-2"
                  >
                     <PenTool size={18} /> Recalculate Stats
                  </button>
                </div>
              </div>

              <div className="bg-red-50 p-4 rounded-xl border border-red-100 flex justify-between items-center">
                 <div>
                    <p className="font-bold text-red-900">Fix "Net Receivable" Zero Error</p>
                    <p className="text-xs text-red-700">Forces all "Pending" transactions to have 0 paid amount.</p>
                 </div>
                 <button 
                    onClick={handleFixPendingMath}
                    className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 font-bold transition-colors shadow-lg shadow-red-200"
                 >
                    Fix Pending Math
                 </button>
              </div>

              {scanResult && scanResult.run && (
                <div className={`p-4 rounded-xl border ${scanResult.errors.length === 0 ? 'bg-emerald-50 border-emerald-100' : 'bg-red-50 border-red-100'}`}>
                   <div className="flex items-center gap-3 mb-2">
                      {scanResult.errors.length === 0 ? (
                        <CheckCircle className="text-emerald-600" size={20} />
                      ) : (
                        <XCircle className="text-red-600" size={20} />
                      )}
                      <h4 className={`font-bold ${scanResult.errors.length === 0 ? 'text-emerald-800' : 'text-red-800'}`}>
                         {scanResult.errors.length === 0 ? 'System Healthy' : 'Discrepancies Found'}
                      </h4>
                   </div>
                   
                   <div className="text-sm space-y-1">
                      <p className="text-gray-600">Scanned <strong>{scanResult.totalScanned}</strong> orders.</p>
                      <p className="text-gray-600">Total Verified Volume: <strong>PKR {scanResult.totalValue.toLocaleString()}</strong></p>
                   </div>

                   {scanResult.errors.length > 0 && (
                     <div className="mt-3 bg-white p-3 rounded-lg border border-red-100 max-h-40 overflow-y-auto">
                        <p className="text-xs font-bold text-red-600 mb-2">Error Report:</p>
                        {scanResult.errors.map((err, idx) => (
                           <div key={idx} className="text-xs text-gray-700 border-b border-gray-50 last:border-none py-1">
                              Order #{err.id}: Stored {err.found}, Calculated {err.expected}
                           </div>
                        ))}
                     </div>
                   )}
                </div>
              )}
           </div>
        </Section>

        <Section title="Database Management" icon={Database}>
           <div className="space-y-4">
             <div className="flex justify-between items-center p-4 bg-gray-50 rounded-xl border border-gray-200">
                <div>
                  <p className="font-medium text-text-main">Backup Database</p>
                  <p className="text-sm text-text-muted">Download a full copy of your data (Sales, Products, Ledger)</p>
                </div>
                <button 
                  onClick={handleBackup}
                  className="px-4 py-2 bg-blue-100 text-blue-700 rounded-lg hover:bg-blue-200 font-medium transition-colors flex items-center gap-2"
                >
                  <Download size={16} /> Download JSON
                </button>
             </div>

             <div className="flex justify-between items-center p-4 bg-gray-50 rounded-xl border border-gray-200">
                <div>
                  <p className="font-medium text-text-main">Restore Database</p>
                  <p className="text-sm text-text-muted">Import data from a backup file (Auto-Recalculates)</p>
                </div>
                <div className="relative">
                  <input 
                    type="file" 
                    accept=".json"
                    onChange={handleRestore}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                  <button 
                    className="px-4 py-2 bg-white border border-gray-300 text-text-main rounded-lg hover:bg-gray-50 font-medium transition-colors flex items-center gap-2"
                  >
                    <Upload size={16} /> Select File
                  </button>
                </div>
             </div>

             <div className="flex justify-between items-center p-4 bg-orange-50 rounded-xl border border-orange-100">
                <div>
                  <p className="font-medium text-orange-800">Recalculate & Round Prices</p>
                  <p className="text-sm text-orange-600">Batch round up Selling Prices & recalculate Costs</p>
                </div>
                <button 
                 onClick={handleBatchRecalculate}
                 className="px-4 py-2 border border-orange-200 text-orange-700 rounded-lg hover:bg-orange-100 transition-colors text-sm font-medium flex items-center gap-2"
                >
                  <RefreshCw size={16} /> Recalculate
                </button>
             </div>
           </div>
        </Section>

        <Section title="Shop Policies & Preferences" icon={Shield}>
           <div className="space-y-4">
             <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl border border-gray-200">
                <div>
                   <p className="font-medium text-text-main">Allow Negative Stock Sales</p>
                   <p className="text-sm text-text-muted">Permit selling items even if inventory count is zero or less.</p>
                </div>
                <button 
                  onClick={() => handlePolicyToggle('allowNegativeStock')}
                  className={`w-12 h-6 rounded-full transition-colors relative ${state.preferences.allowNegativeStock ? 'bg-primary' : 'bg-gray-300'}`}
                >
                   <div className={`w-4 h-4 bg-white rounded-full absolute top-1 transition-all ${state.preferences.allowNegativeStock ? 'left-7' : 'left-1'}`} />
                </button>
             </div>

             <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl border border-gray-200">
                <div>
                   <p className="font-medium text-text-main">Show Profit Margin on POS</p>
                   <p className="text-sm text-text-muted">Display estimated profit calculation during checkout.</p>
                </div>
                <button 
                  onClick={() => handlePolicyToggle('showProfitOnPOS')}
                  className={`w-12 h-6 rounded-full transition-colors relative ${state.preferences.showProfitOnPOS ? 'bg-primary' : 'bg-gray-300'}`}
                >
                   <div className={`w-4 h-4 bg-white rounded-full absolute top-1 transition-all ${state.preferences.showProfitOnPOS ? 'left-7' : 'left-1'}`} />
                </button>
             </div>

             <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl border border-gray-200">
                <div>
                   <p className="font-medium text-text-main">Hide Out-of-Stock Items in POS</p>
                   <p className="text-sm text-text-muted">Remove items with 0 stock from POS search results.</p>
                </div>
                <button 
                  onClick={() => handlePolicyToggle('hideOutOfStockInPOS')}
                  className={`w-12 h-6 rounded-full transition-colors relative ${state.preferences.hideOutOfStockInPOS ? 'bg-primary' : 'bg-gray-300'}`}
                >
                   <div className={`w-4 h-4 bg-white rounded-full absolute top-1 transition-all ${state.preferences.hideOutOfStockInPOS ? 'left-7' : 'left-1'}`} />
                </button>
             </div>

             <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl border border-gray-200">
                <div>
                   <p className="font-medium text-text-main">Hide Unpriced Items in POS</p>
                   <p className="text-sm text-text-muted">Remove items with 0 Price or 0 Cost from POS search results.</p>
                </div>
                <button 
                  onClick={() => handlePolicyToggle('hideUnpricedInPOS')}
                  className={`w-12 h-6 rounded-full transition-colors relative ${state.preferences.hideUnpricedInPOS ? 'bg-primary' : 'bg-gray-300'}`}
                >
                   <div className={`w-4 h-4 bg-white rounded-full absolute top-1 transition-all ${state.preferences.hideUnpricedInPOS ? 'left-7' : 'left-1'}`} />
                </button>
             </div>
           </div>
        </Section>

        <Section title="Access Control" icon={Key}>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-text-muted mb-2">Admin PIN</label>
              <input 
                type="text" 
                maxLength={4}
                value={adminPin}
                onChange={(e) => setAdminPin(e.target.value.replace(/\D/g, ''))}
                className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:border-primary outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-text-muted mb-2">Staff PIN</label>
              <input 
                type="text" 
                maxLength={4}
                value={staffPin}
                onChange={(e) => setStaffPin(e.target.value.replace(/\D/g, ''))}
                className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:border-primary outline-none"
              />
            </div>
          </div>
          <button 
            onClick={handleSaveSecurity}
            className="mt-4 px-6 py-3 bg-primary text-white rounded-xl font-medium hover:bg-blue-600 transition-colors shadow-lg shadow-blue-200"
          >
            Update PIN Codes
          </button>
        </Section>

        <Section title="Danger Zone" icon={AlertTriangle}>
           <div className="space-y-4">
              <div className="flex items-center justify-between p-4 bg-red-50 border border-red-100 rounded-xl">
                 <div>
                    <p className="font-bold text-red-800">Clear Sales History</p>
                    <p className="text-sm text-red-600">Delete all orders and ledger records. Keeps inventory.</p>
                 </div>
                 <button onClick={handleClearSales} className="px-4 py-2 bg-white border border-red-200 text-red-600 rounded-lg hover:bg-red-100 font-bold transition-colors">
                    Clear Sales
                 </button>
              </div>

              <div className="flex items-center justify-between p-4 bg-red-50 border border-red-100 rounded-xl">
                 <div>
                    <p className="font-bold text-red-800">Reset Inventory Values</p>
                    <p className="text-sm text-red-600">Set Stock, Price, and Cost to 0 for all items.</p>
                 </div>
                 <button onClick={handleResetProductValues} className="px-4 py-2 bg-white border border-red-200 text-red-600 rounded-lg hover:bg-red-100 font-bold transition-colors">
                    Reset Values
                 </button>
              </div>

              <div className="flex items-center justify-between p-4 bg-red-50 border border-red-100 rounded-xl">
                 <div>
                    <p className="font-bold text-red-800">Reset Profit Margins</p>
                    <p className="text-sm text-red-600">Set Profit Margin to 0% for all items.</p>
                 </div>
                 <button onClick={handleResetProfitMargins} className="px-4 py-2 bg-white border border-red-200 text-red-600 rounded-lg hover:bg-red-100 font-bold transition-colors">
                    Reset Margins
                 </button>
              </div>

              <div className="flex items-center justify-between p-4 bg-red-50 border border-red-100 rounded-xl">
                 <div>
                    <p className="font-bold text-red-800">Delete Recent Items</p>
                    <p className="text-sm text-red-600">Delete items added in last 24 hours.</p>
                 </div>
                 <button onClick={handleDeleteRecentProducts} className="px-4 py-2 bg-white border border-red-200 text-red-600 rounded-lg hover:bg-red-100 font-bold transition-colors">
                    Delete Recent
                 </button>
              </div>

              <div className="flex items-center justify-between p-4 bg-red-50 border border-red-100 rounded-xl">
                 <div>
                    <p className="font-bold text-red-800">Delete ALL Products</p>
                    <p className="text-sm text-red-600">Permanently delete all inventory items.</p>
                 </div>
                 <button onClick={handleDeleteAllProducts} className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 font-bold transition-colors shadow-lg shadow-red-200">
                    Delete All
                 </button>
              </div>

              <div className="flex items-center justify-between p-4 bg-red-100 border border-red-200 rounded-xl">
                 <div>
                    <p className="font-bold text-red-900">Factory Reset</p>
                    <p className="text-sm text-red-700">Wipe all data and reset to fresh install state.</p>
                 </div>
                 <button onClick={handleFactoryReset} className="px-4 py-2 bg-red-700 text-white rounded-lg hover:bg-red-800 font-bold transition-colors shadow-lg shadow-red-300">
                    Factory Reset
                 </button>
              </div>
           </div>
        </Section>

      </div>
    </div>
  );
};