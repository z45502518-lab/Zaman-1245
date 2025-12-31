
import React, { useState } from 'react';
import { useStore } from '../context/StoreContext';
import { Pill } from 'lucide-react';

export const Login = () => {
  const { state, dispatch } = useStore();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (pin === state.security.adminPin) {
      dispatch({ 
        type: 'LOGIN', 
        payload: { id: 'u1', name: 'Danial', role: 'admin' } 
      });
    } else if (pin === state.security.staffPin) {
      dispatch({ 
        type: 'LOGIN', 
        payload: { id: 'u2', name: 'S. Smith', role: 'staff' } 
      });
    } else {
      setError('Invalid PIN Code.');
      setPin('');
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-surface p-8 rounded-3xl shadow-[0_8px_30px_rgba(0,0,0,0.04)] border border-border">
        <div className="flex flex-col items-center mb-8">
          <div className="w-16 h-16 bg-gradient-to-br from-primary to-blue-600 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-blue-200 mb-4">
            <Pill size={32} />
          </div>
          <h1 className="text-2xl font-bold text-text-main">Danial POS</h1>
          <p className="text-text-muted">Pharmacy Management System</p>
        </div>

        <form onSubmit={handleLogin} className="space-y-6">
          <div>
            <label className="block text-sm font-medium text-text-main mb-2">Access PIN</label>
            <input
              type="password"
              maxLength={4}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
              className="w-full text-center text-3xl tracking-[1em] font-bold py-4 bg-gray-50 border-2 border-border rounded-xl focus:border-primary focus:ring-0 outline-none transition-colors text-text-main"
              placeholder="••••"
              autoFocus
            />
            {error && <p className="text-red-500 text-sm text-center mt-2">{error}</p>}
          </div>
          
          <button 
            type="submit"
            className="w-full bg-primary hover:bg-blue-600 text-white font-semibold py-4 rounded-xl transition-all shadow-lg shadow-blue-100 active:scale-[0.99]"
          >
            Enter System
          </button>
          
          <div className="text-center text-xs text-text-muted mt-4">
            <p>Default Keys:</p>
            <p>Admin: 1234 &nbsp;|&nbsp; Staff: 0000</p>
          </div>
        </form>
      </div>
    </div>
  );
};
