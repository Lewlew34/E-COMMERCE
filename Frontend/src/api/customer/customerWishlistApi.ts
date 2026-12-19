import { apiClient } from '../client';

export const customerWishlistApi = {
  getProductIds: () => apiClient<number[]>('customer/wishlist.php'),
  add: (productId: number) => apiClient<void>('customer/wishlist.php', { method: 'POST', body: { productId } }),
  remove: (productId: number) => apiClient<void>(`customer/wishlist.php?productId=${productId}`, { method: 'DELETE' })
};
