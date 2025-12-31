
import React, { useMemo } from 'react';
import { LayoutGrid, History, Settings, LogOut, Pill, Package, LayoutDashboard, Truck, BookOpen, Wallet, FileText, RefreshCw, Notebook, Users } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { View } from '../types';

export const Sidebar = () => {
  const { state, dispatch } = useStore();

  const jazzCashBalance = useMemo(() => {
    return state.ledger
      .filter(entry => entry.account === 'jazzcash' && entry.status === 'cleared')
      .reduce((acc, entry) => {
        return acc + (entry.type === 'credit' ? entry.amount : -entry.amount);
      }, 0);
  }, [state.ledger]);

  const handleRefresh = async () => {
    try {
      dispatch({ type: 'ADD_TOAST', payload: { message: 'Syncing with server...', type: 'info' } });
      const response = await fetch('/api/db');
      if (response.ok) {
        const data = await response.json();
        dispatch({ type: 'SYNC_WITH_SERVER', payload: data });
      } else {
        dispatch({ type: 'ADD_TOAST', payload: { message: 'Server sync failed', type: 'error' } });
      }
    } catch (error) {
      dispatch({ type: 'ADD_TOAST', payload: { message: 'Connection error', type: 'error' } });
    }
  };

  const NavItem = ({ view, icon: Icon, label }: { view: View, icon: any, label: string }) => (
    <button
      onClick={() => dispatch({ type: 'NAVIGATE', payload: view })}
      className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-colors ${
        state.currentView === view 
          ? 'bg-primary text-white shadow-md shadow-blue-200' 
          : 'text-text-muted hover:bg-white hover:text-primary'
      }`}
    >
      <Icon size={20} />
      <span className="font-medium">{label}</span>
    </button>
  );

  return (
    <div className="w-64 bg-surface border-r border-border h-screen flex flex-col p-6 sticky top-0">
      <div className="flex items-center gap-3 px-2 mb-8">
        <div className="w-10 h-10 bg-gradient-to-br from-primary to-blue-600 rounded-xl flex items-center justify-center text-white shadow-lg shadow-blue-200">
          <Pill size={24} />
        </div>
        <div>
          <h1 className="font-bold text-lg text-text-main">Danial POS</h1>
          <p className="text-xs text-text-muted">Pharmacy System</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1">
        <NavItem view="dashboard" icon={LayoutDashboard} label="Dashboard" />
        <NavItem view="pos" icon={LayoutGrid} label="Point of Sale" />
        <NavItem view="inventory" icon={Package} label="Stock & Medicine" />
        <NavItem view="purchases" icon={Truck} label="Purchases" />
        <NavItem view="customers" icon={Users} label="Customers (Khata)" />
        <NavItem view="ledger" icon={BookOpen} label="Cash Book" />
        <NavItem view="notebook" icon={Notebook} label="Notebook" />
        <NavItem view="reports" icon={FileText} label="Reports & Analytics" />
        <NavItem view="history" icon={History} label="Transactions" />
        <NavItem view="settings" icon={Settings} label="Settings" />
      </nav>

      <div className="mt-auto mb-6">
        <div className="bg-red-50 border border-red-100 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1">
             <div className="p-1.5 bg-red-100 text-red-600 rounded-lg">
               <Wallet size={14} />
             </div>
             <span className="text-xs font-bold text-red-800 uppercase">JazzCash Balance</span>
          </div>
          <p className="text-xl font-bold text-text-main">PKR {jazzCashBalance.toLocaleString()}</p>
        </div>
      </div>

      <div className="pt-6 border-t border-border">
        <div className="flex items-center gap-3 px-4 py-3 mb-2">
          <div className="w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center text-xs font-bold text-gray-600">
            {state.user?.name.charAt(0)}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-text-main truncate">{state.user?.name}</p>
            <p className="text-xs text-text-muted capitalize">{state.user?.role}</p>
          </div>
        </div>
        
        <div className="grid grid-cols-2 gap-2">
          <button 
            onClick={handleRefresh}
            className="flex flex-col items-center justify-center gap-1 px-2 py-2 text-xs text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
            title="Live Sync Data"
          >
            <RefreshCw size={16} />
            <span>Sync</span>
          </button>
          <button 
            onClick={() => dispatch({ type: 'LOGOUT' })}
            className="flex flex-col items-center justify-center gap-1 px-2 py-2 text-xs text-red-500 bg-red-50 hover:bg-red-100 rounded-lg transition-colors"
          >
            <LogOut size={16} />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );
};
