
import React, { useState, useMemo } from 'react';
import { useStore } from '../context/StoreContext';
import { Search, Plus, Trash2, User, Calendar, FileText, DollarSign, X, Save, TrendingUp, Hash, BookOpen, Clock } from 'lucide-react';

export const Notebook = () => {
  const { state, dispatch } = useStore();
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  
  // New Entry Form State
  const [entryForm, setEntryForm] = useState({
    person_name: '',
    amount: 0,
    date: new Date().toISOString().slice(0, 16), // Default to now, local time format approx
    note: ''
  });

  const formatMoney = (amount: number) => `PKR ${amount.toLocaleString()}`;

  // Filter entries based on search
  const filteredEntries = useMemo(() => {
    return state.notebook
      .filter(entry => 
        entry.person_name.toLowerCase().includes(searchTerm.toLowerCase()) || 
        (entry.note && entry.note.toLowerCase().includes(searchTerm.toLowerCase()))
      )
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [state.notebook, searchTerm]);

  // Calculate Metrics
  const stats = useMemo(() => {
    const totalReceived = filteredEntries.reduce((sum, entry) => sum + entry.amount, 0);
    const count = filteredEntries.length;
    return { totalReceived, count };
  }, [filteredEntries]);

  const handleAddEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!entryForm.person_name || entryForm.amount <= 0) {
      dispatch({ type: 'ADD_TOAST', payload: { message: 'Name and valid amount are required', type: 'error' } });
      return;
    }

    dispatch({
      type: 'ADD_NOTEBOOK_ENTRY',
      payload: {
        person_name: entryForm.person_name,
        amount: Number(entryForm.amount),
        date: new Date(entryForm.date).toISOString(),
        note: entryForm.note
      }
    });

    dispatch({ type: 'ADD_TOAST', payload: { message: 'Note added to ledger', type: 'success' } });
    setIsModalOpen(false);
    
    // Reset form but keep date current
    setEntryForm({
      person_name: '',
      amount: 0,
      date: new Date().toISOString().slice(0, 16),
      note: ''
    });
  };

  const handleDelete = async (id: string) => {
    if (confirm('Are you sure you want to delete this record?')) {
      try {
        const response = await fetch(`/api/notebook/${id}`, {
          method: 'DELETE'
        });

        if (!response.ok) {
          throw new Error('Failed to delete on server');
        }

        dispatch({ type: 'DELETE_NOTEBOOK_ENTRY', payload: id });
        dispatch({ type: 'ADD_TOAST', payload: { message: 'Record deleted successfully', type: 'success' } });
      } catch (error) {
        console.error(error);
        dispatch({ type: 'ADD_TOAST', payload: { message: 'Server error: Could not delete record', type: 'error' } });
      }
    }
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
            Notebook Ledger
          </h2>
          <p className="text-text-muted mt-1 ml-1">Track personal payments and vendor history</p>
        </div>
        <button 
          onClick={() => setIsModalOpen(true)}
          className="bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-3 rounded-xl flex items-center gap-2 shadow-lg shadow-indigo-200 transition-all font-medium active:scale-95"
        >
          <Plus size={20} />
          Write Note
        </button>
      </div>

      {/* Search Bar */}
      <div className="relative mb-8 max-w-2xl">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
        <input 
          type="text" 
          placeholder="Search by Person Name (e.g. Tariq Bilal)..." 
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full pl-12 pr-4 py-4 bg-white border border-border rounded-2xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-lg shadow-sm transition-all"
        />
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
        <div className="bg-emerald-50 p-6 rounded-2xl border border-emerald-100 flex items-center gap-5 shadow-sm transition-all hover:shadow-md">
          <div className="p-4 bg-emerald-100 text-emerald-600 rounded-xl">
            <TrendingUp size={32} />
          </div>
          <div>
            <p className="text-sm font-bold text-emerald-800 uppercase mb-1">Total Received</p>
            <h3 className="text-3xl font-bold text-emerald-900">{formatMoney(stats.totalReceived)}</h3>
            {searchTerm && <p className="text-xs text-emerald-700 mt-1">from "{searchTerm}"</p>}
          </div>
        </div>

        <div className="bg-blue-50 p-6 rounded-2xl border border-blue-100 flex items-center gap-5 shadow-sm transition-all hover:shadow-md">
          <div className="p-4 bg-blue-100 text-blue-600 rounded-xl">
            <Hash size={32} />
          </div>
          <div>
            <p className="text-sm font-bold text-blue-800 uppercase mb-1">Payment Count</p>
            <h3 className="text-3xl font-bold text-blue-900">{stats.count} Times</h3>
            {searchTerm && <p className="text-xs text-blue-700 mt-1">transactions found</p>}
          </div>
        </div>
      </div>

      {/* Entries List */}
      <div className="bg-white rounded-2xl border border-border shadow-sm overflow-hidden flex flex-col min-h-[400px]">
        <div className="flex-1 overflow-auto">
          <table className="w-full text-left">
            <thead className="bg-gray-50 border-b border-border sticky top-0 z-10">
              <tr>
                <th className="px-6 py-4 text-xs font-bold text-text-muted uppercase flex items-center gap-2">
                  <Calendar size={14} /> Date
                </th>
                <th className="px-6 py-4 text-xs font-bold text-text-muted uppercase">
                  <div className="flex items-center gap-2"><User size={14} /> Person Name</div>
                </th>
                <th className="px-6 py-4 text-xs font-bold text-text-muted uppercase">
                  <div className="flex items-center gap-2"><FileText size={14} /> Note</div>
                </th>
                <th className="px-6 py-4 text-xs font-bold text-text-muted uppercase text-right">Amount</th>
                <th className="px-6 py-4 text-xs font-bold text-text-muted uppercase text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredEntries.length > 0 ? (
                filteredEntries.map(entry => (
                  <tr key={entry.id} className="hover:bg-gray-50 transition-colors group">
                    <td className="px-6 py-4 text-sm text-text-muted whitespace-nowrap">
                      <div className="font-medium text-gray-700">{new Date(entry.date).toLocaleDateString()}</div>
                      <div className="text-xs opacity-60 flex items-center gap-1 mt-0.5">
                        <Clock size={10} /> {new Date(entry.date).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className="font-semibold text-text-main bg-gray-100 px-2 py-1 rounded-lg text-sm">
                        {entry.person_name}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-sm text-text-muted italic max-w-xs truncate">
                      {entry.note || '-'}
                    </td>
                    <td className="px-6 py-4 text-right font-bold text-emerald-600 text-lg">
                      {formatMoney(entry.amount)}
                    </td>
                    <td className="px-6 py-4 text-center">
                      <button 
                        onClick={() => handleDelete(entry.id)}
                        className="p-2 text-gray-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                        title="Delete Entry"
                      >
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                   <td colSpan={5} className="py-16 text-center text-text-muted flex flex-col items-center justify-center">
                      <BookOpen size={48} className="opacity-10 mb-4" />
                      <p className="font-medium">No records found</p>
                      <p className="text-sm opacity-60">Try searching for a different name or add a new entry.</p>
                   </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Entry Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
           <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-[scaleIn_0.2s_ease-out] border border-white/20">
             <div className="bg-indigo-600 p-6 text-white flex justify-between items-start">
               <div>
                 <h3 className="font-bold text-xl">Add Notebook Entry</h3>
                 <p className="opacity-80 text-sm">Record a payment or transaction</p>
               </div>
               <button onClick={() => setIsModalOpen(false)} className="p-1 hover:bg-white/20 rounded-full transition-colors"><X size={20} /></button>
             </div>
             
             <form onSubmit={handleAddEntry} className="p-6 space-y-5">
               
               <div>
                 <label className="block text-xs font-bold text-text-muted uppercase mb-1.5">Person Name</label>
                 <div className="relative">
                   <User className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                   <input 
                     type="text" 
                     required
                     placeholder="e.g. Tariq Bilal, Vendor X"
                     value={entryForm.person_name}
                     onChange={(e) => setEntryForm({...entryForm, person_name: e.target.value})}
                     className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all"
                     autoFocus
                   />
                 </div>
               </div>

               <div>
                 <label className="block text-xs font-bold text-text-muted uppercase mb-1.5">Amount Received</label>
                 <div className="relative">
                   <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                   <input 
                    type="number" 
                    required
                    min="1"
                    placeholder="0"
                    value={entryForm.amount || ''}
                    onChange={(e) => setEntryForm({...entryForm, amount: Number(e.target.value)})}
                    className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none font-bold text-lg text-text-main transition-all"
                   />
                 </div>
               </div>

               <div>
                 <label className="block text-xs font-bold text-text-muted uppercase mb-1.5">Date & Time</label>
                 <div className="relative">
                   <input 
                    type="datetime-local" 
                    required
                    value={entryForm.date}
                    onChange={(e) => setEntryForm({...entryForm, date: e.target.value})}
                    className="w-full pl-4 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none text-sm transition-all"
                   />
                 </div>
               </div>

               <div>
                 <label className="block text-xs font-bold text-text-muted uppercase mb-1.5">Note (Optional)</label>
                 <textarea 
                   rows={3}
                   placeholder="e.g. Cash given at shop for previous balance..."
                   value={entryForm.note}
                   onChange={(e) => setEntryForm({...entryForm, note: e.target.value})}
                   className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none text-sm resize-none transition-all"
                 />
               </div>

               <div className="pt-2 flex gap-3">
                 <button 
                   type="button"
                   onClick={() => setIsModalOpen(false)}
                   className="flex-1 py-3.5 rounded-xl border border-gray-200 hover:bg-gray-50 font-medium text-text-muted transition-colors"
                 >
                   Cancel
                 </button>
                 <button 
                   type="submit"
                   className="flex-[2] py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold shadow-lg shadow-indigo-200 transition-colors flex items-center justify-center gap-2"
                 >
                   <Save size={18} />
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