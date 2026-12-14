import { useAuth } from './AuthContext';
import React, { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import { wishlistService } from '../services/storageService';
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
    const refresh = () => setStoredWishlist({ userId, ids: userId ? wishlistService.getProductIds(userId) : [] });
    refresh();
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, [userId]);

  const toggleWishlist = (productId: number, productName?: string) => {
    if (!userId) return;
    const isAdded = wishlistService.toggle(productId, userId);
    setStoredWishlist({ userId, ids: wishlistService.getProductIds(userId) });

    if (isAdded) {
      showToast(productName ? `Đã lưu "${productName}" vào mục yêu thích!` : 'Đã thêm vào mục yêu thích!', 'success');
    } else {
      showToast('Đã bỏ khỏi mục yêu thích', 'info');
    }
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
