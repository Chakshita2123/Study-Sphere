import type { ApiSuccessResponse } from '@shared/types/api';

const placeholderHealth: ApiSuccessResponse<{ status: string }> = {
  success: true,
  data: { status: 'bootstrapping' },
};

export default function App() {
  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', padding: '2rem' }}>
      <h1>StudySphere</h1>
      <p>One Campus. One Dashboard. One Smarter Student Life.</p>
      <p>Client workspace status: {placeholderHealth.data.status}</p>
    </main>
  );
}
