import { apiClient } from './client';
import type { ShowroomConfig } from '../modules/customer/showroom/pages/ShowroomPage';

export interface PlatformSettings {
  configured: boolean;
  platformName: string;
  supportHotline: string;
  supportEmail: string;
  commissionRate: number;
  maintenanceMode: boolean;
  allowCod: boolean;
  allowBank: boolean;
  allowCredit: boolean;
  showroom: ShowroomConfig | null;
}

export const platformSettingsApi = {
  get: () => apiClient<PlatformSettings>('common/platform_settings.php'),
  update: (values: Partial<PlatformSettings>) => apiClient<void>('common/platform_settings.php', { method: 'PUT', body: values })
};
