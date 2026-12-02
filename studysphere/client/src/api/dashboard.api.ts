import type { DashboardDto } from '@shared/types/domain';
import { apiRequest } from './client';

export const dashboardKeys = {
  all: ['dashboard'] as const,
};

export function getDashboardApi(): Promise<DashboardDto> {
  return apiRequest<DashboardDto>('/dashboard');
}
