import React, { useEffect, useState } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { ProtectedRoute } from './ProtectedRoute';
import { useAuth } from '../contexts/AuthContext';
import { platformSettingsApi } from '../api/platformSettingsApi';

// Layouts
import { CustomerLayout } from '../layouts/CustomerLayout';
import { AdminLayout } from '../layouts/AdminLayout';
import { SellerLayout } from '../layouts/SellerLayout';
import { AuthLayout } from '../layouts/AuthLayout';

// Auth Pages
import { LoginPage } from '../modules/auth/pages/LoginPage';
import { RegisterCustomerPage } from '../modules/auth/pages/RegisterCustomerPage';
import { RegisterSellerPage } from '../modules/auth/pages/RegisterSellerPage';
import { ForgotPasswordPage } from '../modules/auth/pages/ForgotPasswordPage';

// Customer Pages
import { CustomerHomePage } from '../modules/customer/home/pages/CustomerHomePage';
import { CatalogPage } from '../modules/customer/catalog/pages/CatalogPage';
import { ProductDetailPage } from '../modules/customer/product/pages/ProductDetailPage';
import { CartPage } from '../modules/customer/cart/pages/CartPage';
import { CustomerAccountPage } from '../modules/customer/account/pages/CustomerAccountPage';
import { CheckoutPage } from '../modules/customer/checkout/pages/CheckoutPage';
import { OrderSuccessPage } from '../modules/customer/checkout/pages/OrderSuccessPage';
import { OrderFailedPage } from '../modules/customer/checkout/pages/OrderFailedPage';
import { CustomerOrdersPage } from '../modules/customer/orders/pages/CustomerOrdersPage';
import { OrderDetailPage } from '../modules/customer/orders/pages/OrderDetailPage';
import { WishlistPage } from '../modules/customer/wishlist/pages/WishlistPage';
import { ChatInboxPage } from '../modules/chat/pages/ChatInboxPage';
import { ShowroomPage } from '../modules/customer/showroom/pages/ShowroomPage';

// Admin Pages
import { AdminDashboardPage } from '../modules/admin/dashboard/pages/AdminDashboardPage';
import { AdminUsersPage } from '../modules/admin/users/pages/AdminUsersPage';
import { AdminSellersPage } from '../modules/admin/sellers/pages/AdminSellersPage';
import { AdminCategoriesPage } from '../modules/admin/categories/pages/AdminCategoriesPage';
import { AdminReportsPage } from '../modules/admin/reports/pages/AdminReportsPage';
import { AdminProductsPage } from '../modules/admin/products/pages/AdminProductsPage';
import { AdminSettingsPage } from '../modules/admin/settings/pages/AdminSettingsPage';

// Seller Pages
import { SellerDashboardPage } from '../modules/seller/dashboard/pages/SellerDashboardPage';
import { SellerProductsPage } from '../modules/seller/products/pages/SellerProductsPage';
import { SellerOrdersPage } from '../modules/seller/orders/pages/SellerOrdersPage';
import { SellerAnalyticsPage } from '../modules/seller/analytics/pages/SellerAnalyticsPage';
import { VoucherManagePage } from '../modules/vouchers/VoucherManagePage';

export const AppRoutes: React.FC = () => {
  const { user } = useAuth();
  const location = useLocation();
  const [maintenance, setMaintenance] = useState(false);

  useEffect(() => {
    let active = true;
    const refresh = () =>
      platformSettingsApi
        .get()
        .then(settings => {
          if (active) setMaintenance(settings.maintenanceMode);
        })
        .catch(() => {});
    void refresh();
    const timer = window.setInterval(refresh, 30000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const authPage = ['/login', '/forgot-password'].includes(location.pathname);
  if (maintenance && user?.role?.toLowerCase() !== 'admin' && !authPage) {
    return (
      <main className="min-h-screen flex items-center justify-center p-8 text-center text-slate-700" role="status">
        Hệ thống đang bảo trì. Vui lòng quay lại sau.
      </main>
    );
  }

  return (
    <Routes>
      {/* 1. XÁC THỰC CÔNG KHAI (AUTH ROUTES) */}
      <Route element={<AuthLayout />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterCustomerPage />} />
        <Route path="/seller/register" element={<RegisterSellerPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      </Route>

      {/* 2. PHÂN HỆ KHÁCH HÀNG & MUA SẮM (CUSTOMER STOREFRONT) */}
      <Route element={<CustomerLayout />}>
        {/* 2.1 Các trang công khai */}
        <Route index element={<CustomerHomePage />} />
        <Route path="catalog" element={<CatalogPage />} />
        <Route path="shop/:shopKey" element={<CatalogPage />} />
        <Route path="product/:slug" element={<ProductDetailPage />} />
        <Route path="product/id/:id" element={<ProductDetailPage />} />
        <Route path="showroom" element={<ShowroomPage />} />

        {/* 2.2 Các trang bảo vệ */}
        <Route element={<ProtectedRoute allowedRoles={['customer', 'staff', 'seller', 'admin']} />}>
          <Route path="account" element={<CustomerAccountPage />} />
          <Route path="cart" element={<CartPage />} />
          <Route path="checkout" element={<CheckoutPage />} />
          <Route path="order-success" element={<OrderSuccessPage />} />
          <Route path="order-success/:code" element={<OrderSuccessPage />} />
          <Route path="order-failed" element={<OrderFailedPage />} />
          <Route path="order-history" element={<CustomerOrdersPage />} />
          <Route path="customer/orders/:id" element={<OrderDetailPage />} />
          <Route path="customer/orders" element={<CustomerOrdersPage />} />
          <Route path="wishlist" element={<WishlistPage />} />
          <Route element={<ProtectedRoute allowedRoles={['customer']} />}>
            <Route path="customer/messages" element={<ChatInboxPage />} />
          </Route>
        </Route>
      </Route>

      {/* 3. PHÂN HỆ QUẢN TRỊ VIÊN (ADMIN ROUTES - role: admin) */}
      <Route element={<ProtectedRoute allowedRoles={['admin', 'ADMIN']} />}>
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<Navigate to="/admin/dashboard" replace />} />
          <Route path="dashboard" element={<AdminDashboardPage />} />
          <Route path="users" element={<AdminUsersPage />} />
          <Route path="sellers" element={<AdminSellersPage />} />
          <Route path="products" element={<AdminProductsPage />} />
          <Route path="categories" element={<AdminCategoriesPage />} />
          <Route path="reports" element={<AdminReportsPage />} />
          <Route path="settings" element={<AdminSettingsPage />} />
          <Route path="vouchers" element={<VoucherManagePage />} />
          <Route path="*" element={<Navigate to="/admin/dashboard" replace />} />
        </Route>
      </Route>

      {/* 4. PHÂN HỆ NGƯỜI BÁN HÀNG (SELLER ROUTES - role: staff / seller) */}
      <Route element={<ProtectedRoute allowedRoles={['staff', 'seller', 'SELLER']} />}>
        <Route path="/seller" element={<SellerLayout />}>
          <Route index element={<Navigate to="/seller/dashboard" replace />} />
          <Route path="dashboard" element={<SellerDashboardPage />} />
          <Route path="products" element={<SellerProductsPage />} />
          <Route path="orders" element={<SellerOrdersPage />} />
          <Route path="orders/:id" element={<OrderDetailPage seller />} />
          <Route path="messages" element={<ChatInboxPage />} />
          <Route path="analytics" element={<SellerAnalyticsPage />} />
          <Route path="vouchers" element={<VoucherManagePage />} />
          <Route path="*" element={<Navigate to="/seller/dashboard" replace />} />
        </Route>
      </Route>

      {/* 5. WILDCARD FALLBACK */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};
