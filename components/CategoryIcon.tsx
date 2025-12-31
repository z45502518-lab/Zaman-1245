
import React from 'react';
import { Pill, FlaskConical, Syringe, Stethoscope, Zap, Smile, Package, Thermometer, Activity } from 'lucide-react';

export const CategoryIcon = ({ category, size = 24, className = '' }: { category: string, size?: number, className?: string }) => {
  const getIcon = () => {
    switch (category) {
      case 'Tablets': return <Pill size={size} strokeWidth={1.5} />;
      case 'Syrups': return <FlaskConical size={size} strokeWidth={1.5} />;
      case 'Injections': return <Syringe size={size} strokeWidth={1.5} />;
      case 'First Aid': return <Stethoscope size={size} strokeWidth={1.5} />;
      case 'Supplements': return <Zap size={size} strokeWidth={1.5} />;
      case 'Personal Care': return <Smile size={size} strokeWidth={1.5} />;
      default: return <Package size={size} strokeWidth={1.5} />;
    }
  };

  return <div className={className}>{getIcon()}</div>;
};
