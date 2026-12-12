import { apiClient } from '../client';

export interface SellerPaymentRecord {
  orderId: number;
  orderCode: string;
  transactionId: string | null;
  paymentMethod: string;
  amount: number;
  createdAt: string;
  paymentStatus: string;
  statusKey: 'paid' | 'pending' | 'failed';
}

export const sellerTransactionApi = {
  async getPaymentHistory(): Promise<SellerPaymentRecord[]> {
    return apiClient<SellerPaymentRecord[]>('seller/transactions.php');
  }
};
