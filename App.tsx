
import React from 'react';
import { StoreProvider, useStore } from './context/StoreContext';
import { Sidebar } from './components/Sidebar';
import { ToastContainer } from './components/Toast';
import { POS } from './pages/POS';
import { Login } from './pages/Login';
import { History } from './pages/History';
import { Settings } from './pages/Settings';
import { Inventory } from './pages/Inventory';
import { Dashboard } from './pages/Dashboard';
import { Purchases } from './pages/Purchases';
import { Ledger } from './pages/Ledger';
import { Reports } from './pages/Reports';
import { Notebook } from './pages/Notebook';
import { Customers } from './pages/Customers';

const MainLayout = () => {
  const { state } = useStore();

  if (!state.user) {
    return <Login />;
  }

  const renderView = () => {
    switch (state.currentView) {
      case 'dashboard': return <Dashboard />;
      case 'pos': return <POS />;
      case 'history': return <History />;
      case 'settings': return <Settings />;
      case 'inventory': return <Inventory />;
      case 'purchases': return <Purchases />;
      case 'ledger': return <Ledger />;
      case 'notebook': return <Notebook />;
      case 'reports': return <Reports />;
      case 'customers': return <Customers />;
      default: return <Dashboard />;
    }
  };

  return (
    <div className="flex h-screen bg-background font-sans text-text-main overflow-hidden">
      <Sidebar />
      <main className="flex-1 flex overflow-hidden relative min-w-0">
        {renderView()}
      </main>
    </div>
  );
};

const App = () => {
  return (
    <StoreProvider>
      <MainLayout />
      <ToastContainer />
    </StoreProvider>
  );
};

export default App;
