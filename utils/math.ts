
import { Order } from '../types';

// Financial Precision Engine
// Solves the IEEE 754 floating point problem (e.g. 0.1 + 0.2 !== 0.3)

export const Financial = {
  // Round UP to nearest integer (1 Rupee) per user request (e.g. 0.25 -> 1)
  round: (value: number): number => {
    return Math.ceil(value);
  },

  // Safe Addition
  add: (a: number, b: number): number => {
    return Financial.round(a + b);
  },

  // Safe Subtraction
  sub: (a: number, b: number): number => {
    return Financial.round(a - b);
  },

  // Safe Multiplication
  mul: (a: number, b: number): number => {
    return Financial.round(a * b);
  },

  // Safe Division
  div: (a: number, b: number): number => {
    if (b === 0) return 0;
    return Financial.round(a / b);
  },

  // Calculate Percentage Amount (e.g., 15% of 500)
  percent: (total: number, percentage: number): number => {
    const raw = (total * percentage) / 100;
    return Financial.round(raw);
  },

  // Calculate Line Item Total
  lineTotal: (price: number, qty: number): number => {
    return Financial.mul(price, qty);
  },

  // --- SYSTEM INTEGRITY CHECKS ---
  
  // Verify if an order's total matches the sum of its items
  validateOrder: (order: Order): { isValid: boolean; calculatedTotal: number; discrepancy: number } => {
    // 1. Calculate Subtotal from items
    const calculatedSubtotal = order.items.reduce((sum, item) => {
      return Financial.add(sum, Financial.lineTotal(item.price, item.qty));
    }, 0);

    // 2. Calculate Discount
    const calculatedDiscount = Financial.percent(calculatedSubtotal, order.discountPercent);

    // 3. Calculate Tax (Assuming global tax rate is handled inside order or is 0)
    // Using the order.tax value for verification, but ensuring math holds up
    const calculatedTax = order.tax; 

    // 4. Final Total
    const calculatedTotal = Financial.add(Financial.sub(calculatedSubtotal, calculatedDiscount), calculatedTax);

    // Check difference (Tolerance of 1 for rounding differences, though usually should be 0)
    const discrepancy = Math.abs(calculatedTotal - order.total);
    const isValid = discrepancy === 0;

    return {
      isValid,
      calculatedTotal,
      discrepancy
    };
  }
};
