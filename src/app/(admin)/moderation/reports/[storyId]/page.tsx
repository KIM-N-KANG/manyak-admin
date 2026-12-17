import { LoadingBoundary } from '@/components/admin/loading-boundary';
import { PageSkeleton } from '@/components/admin/loading-ui';
import { ReportDetailScreen } from '@/features/moderation/reports-screen';

export default async function Page({
  params,
}: {
  params: Promise<{ storyId: string }>;
}) {
  return (
    <LoadingBoundary fallback={<PageSkeleton immediate layout="detail" />}>
      <ReportDetailScreen storyId={(await params).storyId} />
    </LoadingBoundary>
  );
}
