import React, { useEffect } from 'react';
import { useStore } from '../context/StoreContext';
import { X, CheckCircle, AlertCircle, Info } from 'lucide-react';

const ToastItem = ({ id, message, type }: { id: string, message: string, type: 'success' | 'error' | 'info' }) => {
  const { dispatch } = useStore();

  useEffect(() => {
    const timer = setTimeout(() => {
      dispatch({ type: 'REMOVE_TOAST', payload: id });
    }, 3000);
    return () => clearTimeout(timer);
  }, [id, dispatch]);

  const bgColors = {
    success: 'bg-emerald-50 border-emerald-200 text-emerald-800',
    error: 'bg-red-50 border-red-200 text-red-800',
    info: 'bg-blue-50 border-blue-200 text-blue-800'
  };

  const Icons = {
    success: CheckCircle,
    error: AlertCircle,
    info: Info
  };

  const Icon = Icons[type];

  return (
    <div className={`flex items-center gap-3 px-4 py-3 rounded-lg shadow-lg border mb-3 transition-all animate-[slideIn_0.3s_ease-out] ${bgColors[type]}`}>
      <Icon size={20} />
      <span className="text-sm font-medium">{message}</span>
      <button onClick={() => dispatch({ type: 'REMOVE_TOAST', payload: id })} className="ml-auto opacity-60 hover:opacity-100">
        <X size={16} />
      </button>
    </div>
  );
};

export const ToastContainer = () => {
  const { state } = useStore();
  
  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end">
      {state.toasts.map(toast => (
        <ToastItem key={toast.id} {...toast} />
      ))}
    </div>
  );
};