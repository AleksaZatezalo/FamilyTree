import { Suspense, lazy } from 'react';
import { Route, Routes } from 'react-router';
import { Spinner } from './components/ui/Feedback';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';

// The family page brings in the diagram library, which the home page does not need.
const FamilyPage = lazy(() =>
  import('./pages/FamilyPage').then((module) => ({ default: module.FamilyPage })),
);

function PageLoading() {
  return (
    <div className="grid min-h-screen place-items-center bg-slate-50">
      <Spinner label="Loading" />
    </div>
  );
}

export function App() {
  return (
    <Suspense fallback={<PageLoading />}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/families/:familyId" element={<FamilyPage />} />
        <Route path="/families/:familyId/members/:memberId" element={<FamilyPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}
