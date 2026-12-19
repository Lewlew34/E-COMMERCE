import { useAuth } from './AuthContext';
import React, { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import { wishlistService } from '../services/storageService';
import { customerWishlistApi } from '../api/customer/customerWishlistApi';
import { useToast } from './ToastContext';

interface WishlistContextType {
  wishlistIds: number[];
  toggleWishlist: (productId: number, productName?: string) => void;
  isInWishlist: (productId: number) => boolean;
  totalWishlistCount: number;
}

const WishlistContext = createContext<WishlistContextType | undefined>(undefined);

export const WishlistProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const userId = Number(user?.id) || 0;
  const [storedWishlist, setStoredWishlist] = useState<{ userId: number; ids: number[] }>({ userId: 0, ids: [] });
  const wishlistIds = storedWishlist.userId === userId ? storedWishlist.ids : [];
  const { showToast } = useToast();

  useEffect(() => {
    let active = true;
    if (!userId) {
      setStoredWishlist({ userId: 0, ids: [] });
      return;
    }
    const refresh = async () => {
      try {
        const legacyIds = wishlistService.getProductIds(userId);
        for (const productId of legacyIds) await customerWishlistApi.add(productId);
        const ids = await customerWishlistApi.getProductIds();
        if (active) setStoredWishlist({ userId, ids });
        if (legacyIds.length) wishlistService.removeUser(userId);
      } catch (error) {
        if (active) showToast(error instanceof Error ? error.message : 'Không thể tải mục yêu thích.', 'error');
      }
    };
    void refresh();
    return () => { active = false; };
  }, [userId, showToast]);

  const toggleWishlist = (productId: number, productName?: string) => {
    if (!userId) return;
    const isAdded = !wishlistIds.includes(productId);
    const request = isAdded ? customerWishlistApi.add(productId) : customerWishlistApi.remove(productId);
    void request.then(async () => {
      setStoredWishlist({ userId, ids: await customerWishlistApi.getProductIds() });
      showToast(isAdded ? (productName ? `Đã lưu "${productName}" vào mục yêu thích!` : 'Đã thêm vào mục yêu thích!') : 'Đã bỏ khỏi mục yêu thích', isAdded ? 'success' : 'info');
    }).catch(error => showToast(error instanceof Error ? error.message : 'Không thể cập nhật mục yêu thích.', 'error'));
  };

  const isInWishlist = (productId: number): boolean => {
    return wishlistIds.includes(productId);
  };

  return (
    <WishlistContext.Provider
      value={{
        wishlistIds,
        toggleWishlist,
        isInWishlist,
        totalWishlistCount: wishlistIds.length
      }}
    >
      {children}
    </WishlistContext.Provider>
  );
};

export const useWishlist = (): WishlistContextType => {
  const context = useContext(WishlistContext);
  if (!context) {
    throw new Error('useWishlist must be used within a WishlistProvider');
  }
  return context;
};
