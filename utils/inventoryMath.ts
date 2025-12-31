
import { Financial } from './math';

export const InventoryMath = {
  /**
   * Calculates the normalized impact on inventory.
   * Simplified: inputQuantity is treated directly as base units.
   */
  calculateImpact: (
    inputQuantity: number,
    totalBillAmount: number,
    packSize: number = 1, // Deprecated, unused in logic
    purchaseType: 'box' | 'loose' = 'loose' // Deprecated, unused in logic
  ) => {
    // Always treat input as direct units
    let totalBaseUnits = inputQuantity;
    let calculatedUnitCost = 0;

    if (totalBaseUnits > 0) {
      calculatedUnitCost = totalBillAmount / totalBaseUnits;
    }

    return {
      totalBaseUnits,
      calculatedUnitCost: Financial.round(calculatedUnitCost),
      totalBill: totalBillAmount
    };
  },

  /**
   * Formats total base units into a simple string.
   * Simplified: Just returns the count.
   */
  formatStockDisplay: (totalUnits: number, packSize: number = 1) => {
    return `${totalUnits}`;
  }
};
