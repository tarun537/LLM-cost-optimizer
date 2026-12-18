import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { LoadingState } from '@/components/LoadingState';
import { WorkloadProvider } from '@/features/workloads/WorkloadContext';
import { AppLayout } from '@/layouts/AppLayout';
import { LandingPage } from '@/pages/LandingPage';

const WorkloadsPage = lazy(() =>
  import('@/pages/WorkloadsPage').then((m) => ({ default: m.WorkloadsPage })),
);
const WorkloadReviewPage = lazy(() =>
  import('@/pages/WorkloadReviewPage').then((m) => ({ default: m.WorkloadReviewPage })),
);
const ResultsDashboardPage = lazy(() =>
  import('@/pages/ResultsDashboardPage').then((m) => ({ default: m.ResultsDashboardPage })),
);
const PublicReportPage = lazy(() =>
  import('@/pages/PublicReportPage').then((m) => ({ default: m.PublicReportPage })),
);
const NotFoundPage = lazy(() =>
  import('@/pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })),
);

export function App() {
  return (
    <WorkloadProvider>
      <BrowserRouter>
        <Suspense fallback={<LoadingState label="Loading page..." />}>
          <Routes>
            <Route element={<AppLayout />}>
              <Route path="/" element={<LandingPage />} />
              <Route path="/workloads" element={<WorkloadsPage />} />
              <Route path="/workloads/review" element={<WorkloadReviewPage />} />
              <Route path="/results" element={<ResultsDashboardPage />} />
              <Route path="/report/:token" element={<PublicReportPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </WorkloadProvider>
  );
}

export default App;
