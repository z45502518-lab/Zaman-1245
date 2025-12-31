
import React, { useState, useMemo } from 'react';
import { useStore } from '../context/StoreContext';
import { BookOpen, TrendingUp, TrendingDown, Clock, Plus, Check, Trash2, Search, Filter, DollarSign, ChevronLeft, ChevronRight } from 'lucide-react';
import { LedgerEntry } from '../types';

export const Ledger = () => {
  const { state, dispatch } = useStore();
  const [filter, setFilter] = useState<'all' | 'cash' | 'jazzcash' | 'pending'>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;
  
  // New Entry Form State
  const [entryForm, setEntryForm] = useState<{
    description: string;
    amount: number;
    type: 'credit' | 'debit';
    account: 'cash' | 'jazzcash' | 'bank';
    status: 'cleared' | 'pending';
  }>({
    description: '',
    amount: 0,
    type: 'credit',
    account: 'cash',
    status: 'cleared'
  });

  const formatMoney = (amount: number) => `PKR ${amount.toLocaleString()}`;

  const stats = useMemo(() => {
    let cashBalance = 0;
    let jazzCashBalance = 0;
    let totalReceivables = 0;

    state.ledger.forEach(entry => {
      if (entry.status === 'cleared') {
        const val = entry.type === 'credit' ? entry.amount : -entry.amount;
        if (entry.account === 'cash') cashBalance += val;
        if (entry.account === 'jazzcash') jazzCashBalance += val;
      }
      if (entry.status === 'pending' && entry.type === 'credit') {
        totalReceivables += entry.amount;
      }
    });

    return { cashBalance, jazzCashBalance, totalReceivables };
  }, [state.ledger]);

  const filteredEntries = useMemo(() => {
    return state.ledger.filter(entry => {
      if (filter === 'all') return true;
      if (filter === 'pending') return entry.status === 'pending';
      return entry.account === filter;
    });
  }, [state.ledger, filter]);

  // Pagination Safety Check: If current page becomes empty after deletion, go back
  React.useEffect(() => {
    const maxPage = Math.ceil(filteredEntries.length / itemsPerPage);
    if (currentPage > maxPage && maxPage > 0) {
      setCurrentPage(maxPage);
    }
  }, [filteredEntries.length, currentPage]);

  React.useEffect(() => { setCurrentPage(1); }, [filter]);

  const totalPages = Math.ceil(filteredEntries.length / itemsPerPage);
  const paginatedEntries = filteredEntries.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);


  const handleAddEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!entryForm.description || entryForm.amount <= 0) return;

    dispatch({ type: 'ADD_LEDGER_ENTRY', payload: entryForm });
    dispatch({ type: 'ADD_TOAST', payload: { message: 'Entry added successfully', type: 'success' } });
    setIsModalOpen(false);
    setEntryForm({ description: '', amount: 0, type: 'credit', account: 'cash', status: 'cleared' });
  };

  const toggleStatus = (entry: LedgerEntry) => {
    dispatch({ 
      type: 'UPDATE_LEDGER_ENTRY', 
      payload: { ...entry, status: entry.status === 'pending' ? 'cleared' : 'pending' } 
    });
  };

  return (
    <div className="flex-1 h-screen overflow-y-auto bg-background p-8">
      
      {/* Header */}
      <div className="flex justify-between items-start mb-8">
        <div>
          <h2 className="text-2xl font-bold text-text-main flex items-center gap-3">
            <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
               <BookOpen size={24} />
            </div>
            Cash Book & Ledger
          </h2>
          <p className="text-text-muted mt-1 ml-1">Track cash flow, JazzCash, and customer credit</p>
        </div>
        <button 
          onClick={() => setIsModalOpen(true)}
          className="bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-3 rounded-xl flex items-center gap-2 shadow-lg shadow-indigo-200 transition-all font-medium"
        >
          <Plus size={20} />
          Add Entry
        </button>
      </div>

      {/* Dashboard Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <div className="bg-white p-6 rounded-2xl border border-border shadow-sm">
          <div className="flex justify-between items-start mb-2">
            <p className="text-text-muted text-sm font-medium">Cash in Hand</p>
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg"><DollarSign size={20} /></div>
          </div>
          <h3 className="text-2xl font-bold text-text-main">{formatMoney(stats.cashBalance)}</h3>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-border shadow-sm">
          <div className="flex justify-between items-start mb-2">
            <p className="text-text-muted text-sm font-medium">JazzCash Balance</p>
            <div className="p-2 bg-red-50 text-red-600 rounded-lg font-bold text-xs">JC</div>
          </div>
          <h3 className="text-2xl font-bold text-text-main">{formatMoney(stats.jazzCashBalance)}</h3>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-border shadow-sm">
          <div className="flex justify-between items-start mb-2">
            <p className="text-text-muted text-sm font-medium">Pending Receivables (Udhaar)</p>
            <div className="p-2 bg-orange-50 text-orange-600 rounded-lg"><Clock size={20} /></div>
          </div>
          <h3 className="text-2xl font-bold text-orange-600">{formatMoney(stats.totalReceivables)}</h3>
        </div>
      </div>

      {/* Filters */}
      <div className="flex gap-2 mb-6">
         {['all', 'cash', 'jazzcash', 'pending'].map((f) => (
           <button
            key={f}
            onClick={() => setFilter(f as any)}
            className={`px-4 py-2 rounded-lg text-sm font-medium capitalize transition-colors ${filter === f ? 'bg-text-main text-white' : 'bg-white border border-border text-text-muted hover:bg-gray-50'}`}
           >
             {f === 'jazzcash' ? 'JazzCash' : f}
           </button>
         ))}
      </div>

      {/* Ledger Table */}
      <div className="bg-white rounded-2xl border border-border shadow-sm overflow-hidden flex flex-col min-h-[500px]">
        <div className="flex-1">
          <table className="w-full text-left">
            <thead className="bg-gray-50 border-b border-border">
              <tr>
                <th className="px-6 py-4 text-xs font-bold text-text-muted uppercase">Date</th>
                <th className="px-6 py-4 text-xs font-bold text-text-muted uppercase">Description</th>
                <th className="px-6 py-4 text-xs font-bold text-text-muted uppercase">Account</th>
                <th className="px-6 py-4 text-xs font-bold text-text-muted uppercase text-right">Amount</th>
                <th className="px-6 py-4 text-xs font-bold text-text-muted uppercase text-center">Status</th>
                <th className="px-6 py-4 text-xs font-bold text-text-muted uppercase text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {paginatedEntries.length > 0 ? (
                paginatedEntries.map(entry => (
                  <tr key={entry.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4 text-sm text-text-muted">
                      {new Date(entry.date).toLocaleDateString()}
                      <span className="block text-xs opacity-60">{new Date(entry.date).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</span>
                    </td>
                    <td className="px-6 py-4 font-medium text-text-main">{entry.description}</td>
                    <td className="px-6 py-4">
                      <span className={`px-2 py-1 rounded text-xs font-bold uppercase ${
                        entry.account === 'jazzcash' ? 'bg-red-50 text-red-600' : 'bg-green-50 text-green-700'
                      }`}>
                        {entry.account}
                      </span>
                    </td>
                    <td className={`px-6 py-4 text-right font-bold ${entry.type === 'credit' ? 'text-emerald-600' : 'text-red-500'}`}>
                      {entry.type === 'credit' ? '+' : '-'}{formatMoney(entry.amount)}
                    </td>
                    <td className="px-6 py-4 text-center">
                      <button 
                        onClick={() => toggleStatus(entry)}
                        className={`px-3 py-1 rounded-full text-xs font-bold transition-all ${
                          entry.status === 'cleared' 
                            ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200' 
                            : 'bg-orange-100 text-orange-800 hover:bg-orange-200 animate-pulse'
                        }`}
                      >
                        {entry.status === 'cleared' ? 'Cleared' : 'Pending'}
                      </button>
                    </td>
                    <td className="px-6 py-4 text-center">
                      <button 
                        onClick={(e) => {
                           e.stopPropagation();
                           dispatch({ type: 'DELETE_LEDGER_ENTRY', payload: entry.id });
                           dispatch({ type: 'ADD_TOAST', payload: { message: 'Ledger entry deleted', type: 'success' } });
                        }}
                        className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                        title="Delete Entry"
                      >
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                   <td colSpan={6} className="py-12 text-center text-text-muted">No records found.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="px-6 py-4 border-t border-border bg-gray-50 flex items-center justify-between">
             <div className="text-sm text-text-muted">
                Showing {Math.min((currentPage - 1) * itemsPerPage + 1, filteredEntries.length)} to {Math.min(currentPage * itemsPerPage, filteredEntries.length)} of {filteredEntries.length}
             </div>
             <div className="flex items-center gap-2">
                <button 
                  onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                  disabled={currentPage === 1}
                  className="p-2 rounded-lg bg-white border border-gray-200 disabled:opacity-50 hover:bg-gray-100 transition-colors text-text-main"
                >
                  <ChevronLeft size={18} />
                </button>
                <span className="px-4 py-2 bg-white border border-gray-200 rounded-lg text-sm font-medium text-text-main">
                  Page {currentPage} of {totalPages}
                </span>
                <button 
                  onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                  disabled={currentPage === totalPages}
                  className="p-2 rounded-lg bg-white border border-gray-200 disabled:opacity-50 hover:bg-gray-100 transition-colors text-text-main"
                >
                  <ChevronRight size={18} />
                </button>
             </div>
          </div>
        )}
      </div>

      {/* Add Entry Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/30 backdrop-blur-sm flex items-center justify-center z-50 p-4">
           <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-[scaleIn_0.2s_ease-out]">
             <div className="bg-indigo-600 p-6 text-white">
               <h3 className="font-bold text-xl">Add Ledger Entry</h3>
               <p className="opacity-80 text-sm">Record income, expense, or credit</p>
             </div>
             <form onSubmit={handleAddEntry} className="p-6 space-y-4">
               
               <div>
                 <label className="block text-xs font-bold text-text-muted uppercase mb-1">Description</label>
                 <input 
                   type="text" 
                   required
                   placeholder="e.g. Payment from Ali, Tea Expense..."
                   value={entryForm.description}
                   onChange={(e) => setEntryForm({...entryForm, description: e.target.value})}
                   className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none"
                   autoFocus
                 />
               </div>

               <div className="grid grid-cols-2 gap-4">
                 <div>
                   <label className="block text-xs font-bold text-text-muted uppercase mb-1">Amount</label>
                   <input 
                    type="number" 
                    required
                    min="1"
                    onFocus={(e) => e.target.select()}
                    value={entryForm.amount || ''}
                    onChange={(e) => setEntryForm({...entryForm, amount: Number(e.target.value)})}
                    className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none font-bold"
                   />
                 </div>
                 <div>
                   <label className="block text-xs font-bold text-text-muted uppercase mb-1">Type</label>
                   <select 
                     value={entryForm.type}
                     onChange={(e) => setEntryForm({...entryForm, type: e.target.value as any})}
                     className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none"
                   >
                     <option value="credit">Income (In)</option>
                     <option value="debit">Expense (Out)</option>
                   </select>
                 </div>
               </div>

               <div className="grid grid-cols-2 gap-4">
                 <div>
                   <label className="block text-xs font-bold text-text-muted uppercase mb-1">Account</label>
                   <select 
                     value={entryForm.account}
                     onChange={(e) => setEntryForm({...entryForm, account: e.target.value as any})}
                     className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none"
                   >
                     <option value="cash">Cash Drawer</option>
                     <option value="jazzcash">JazzCash</option>
                     <option value="bank">Bank</option>
                   </select>
                 </div>
                 <div>
                   <label className="block text-xs font-bold text-text-muted uppercase mb-1">Status</label>
                   <select 
                     value={entryForm.status}
                     onChange={(e) => setEntryForm({...entryForm, status: e.target.value as any})}
                     className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none"
                   >
                     <option value="cleared">Cleared (Received/Paid)</option>
                     <option value="pending">Pending (Udhaar)</option>
                   </select>
                 </div>
               </div>

               <div className="pt-2 flex gap-3">
                 <button 
                   type="button"
                   onClick={() => setIsModalOpen(false)}
                   className="flex-1 py-3 rounded-xl border border-gray-200 hover:bg-gray-50 font-medium text-text-muted transition-colors"
                 >
                   Cancel
                 </button>
                 <button 
                   type="submit"
                   className="flex-[2] py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold shadow-lg shadow-indigo-200 transition-colors"
                 >
                   Save Entry
                 </button>
               </div>

             </form>
           </div>
        </div>
      )}
    </div>
  );
};
