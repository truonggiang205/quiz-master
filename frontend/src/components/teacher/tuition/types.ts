import type { PaymentMethod } from '../../../types/teaching';

export interface AdjustmentForm {
  type: 'SURCHARGE' | 'DISCOUNT';
  mode: 'FIXED' | 'PERCENT';
  amount: number;
  percent: number;
  reason: string;
  selectedTuitionIds: string[];
}

export interface PaymentForm {
  amount: number;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  note: string;
}
