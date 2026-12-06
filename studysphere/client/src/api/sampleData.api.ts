import type { SampleDataSummaryDto } from '@shared/types/domain';
import { apiRequest } from './client';

export const sampleDataKeys = {
  status: ['sampleData', 'status'] as const,
};

export function getSampleDataStatusApi(): Promise<SampleDataSummaryDto> {
  return apiRequest<SampleDataSummaryDto>('/sample-data/status');
}

export function loadSampleDataApi(): Promise<SampleDataSummaryDto> {
  return apiRequest<SampleDataSummaryDto>('/sample-data', {
    method: 'POST',
  });
}

export function clearSampleDataApi(): Promise<{
  cleared: true;
  deleted: SampleDataSummaryDto['counts'];
}> {
  return apiRequest<{ cleared: true; deleted: SampleDataSummaryDto['counts'] }>('/sample-data', {
    method: 'DELETE',
  });
}
