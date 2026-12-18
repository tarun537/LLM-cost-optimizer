import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { WorkloadProvider } from '@/features/workloads/WorkloadContext';
import { AppLayout } from '@/layouts/AppLayout';
import { LandingPage } from '@/pages/LandingPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { PublicReportPage } from '@/pages/PublicReportPage';
import { ResultsDashboardPage } from '@/pages/ResultsDashboardPage';
import { WorkloadReviewPage } from '@/pages/WorkloadReviewPage';
import { WorkloadsPage } from '@/pages/WorkloadsPage';

export function App() {
  return (
    <WorkloadProvider>
      <BrowserRouter>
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
      </BrowserRouter>
    </WorkloadProvider>
  );
}

export default App;
