import { apiClient } from '../client';
import type { Brand, Category } from '../../types/ecommerce.types';

type CategoryRow = { id: number; name: string; slug: string; parent_id: number | null; description: string | null };
export const adminCatalogApi = {
  async getCategories(): Promise<Category[]> {
    const rows = await apiClient<CategoryRow[]>('admin/catalog.php?resource=categories');
    return rows.map(row => ({ id: Number(row.id), name: row.name, slug: row.slug, parentId: row.parent_id, description: row.description || '' }));
  },
  getBrands: () => apiClient<Brand[]>('admin/catalog.php?resource=brands'),
  createCategory: (data: Omit<Category, 'id'>) => apiClient<{id: number}>('admin/catalog.php?resource=categories', { method: 'POST', body: data }),
  createBrand: (data: Omit<Brand, 'id'>) => apiClient<{id: number}>('admin/catalog.php?resource=brands', { method: 'POST', body: data }),
  deleteCategory: (id: number) => apiClient<void>(`admin/catalog.php?resource=categories&id=${id}`, { method: 'DELETE' }),
  deleteBrand: (id: number) => apiClient<void>(`admin/catalog.php?resource=brands&id=${id}`, { method: 'DELETE' })
};
