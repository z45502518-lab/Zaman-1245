import React from 'react';

export const StockIndicator = ({ current, max }: { current: number; max: number }) => {
  const percentage = Math.max(0, Math.min(100, (current / max) * 100));
  
  let colorClass = 'bg-secondary'; // Healthy
  if (percentage < 20) colorClass = 'bg-red-500'; // Critical
  else if (percentage < 40) colorClass = 'bg-orange-400'; // Low

  return (
    <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden">
      <div 
        className={`h-full rounded-full transition-all duration-500 ${colorClass}`} 
        style={{ width: `${percentage}%` }}
      />
    </div>
  );
};