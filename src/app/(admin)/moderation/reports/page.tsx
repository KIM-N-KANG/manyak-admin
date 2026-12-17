import { LoadingBoundary } from '@/components/admin/loading-boundary';
import { PageSkeleton } from '@/components/admin/loading-ui';
import { ReportsScreen } from '@/features/moderation/reports-screen';

export default function Page() {
  return (
    <LoadingBoundary
      fallback={<PageSkeleton immediate columns={6} layout="list" />}>
      <ReportsScreen />
    </LoadingBoundary>
  );
}
