'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { FetchError } from '@/api/mutator/custom-instance';
import {
  DataTable,
  dateTime,
  PageHeading,
  QueryState,
  Status,
  TextLink,
} from '@/components/admin/data-ui';
import { HelpTooltip } from '@/components/admin/help-tooltip';
import { DetailSkeleton, TableSkeleton } from '@/components/admin/loading-ui';
import { PageNavigation } from '@/components/admin/page-navigation';
import { SuccessNotice } from '@/components/admin/reason-dialog';
import { useManagementList } from '@/features/management/use-management-list';
import { useApi } from '@/features/shared/use-api';
import { cn } from '@/lib/utils';

import { useReportResolve } from './report-resolve-dialog';
import {
  elapsed,
  reasonCount,
  reportDetail,
  reportPage,
  reportReasonLabel,
  reportReasons,
  reportStoryState,
  resolutionLabel,
  type StoryReportDetail,
  type StoryReportSummary,
} from './reports';

export const reportsListUrl = '/api/moderation/reports';

/**
 * 403은 공통 오류 상자 대신 권한 문구로 보인다.
 * @param error 조회 오류
 * @returns 권한이 없으면 true
 */
function forbidden(error: Error | null) {
  return error instanceof FetchError && error.status === 403;
}

function Elapsed({ seconds }: { seconds: number }) {
  const { text, level } = elapsed(seconds);

  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 font-mono',
        level === 'danger' && 'font-semibold text-destructive',
        level === 'warning' && 'font-semibold text-warning-foreground',
      )}>
      {text}
      {level === 'danger' ? (
        <span className="rounded-sm bg-destructive px-1.5 py-0.5 font-sans text-xs text-destructive-foreground">
          24시간 이상
        </span>
      ) : level === 'warning' ? (
        <span className="rounded-sm bg-warning-soft px-1.5 py-0.5 font-sans text-xs">
          12시간 이상
        </span>
      ) : null}
    </span>
  );
}

export function ReportsScreen() {
  const { query, href } = useManagementList<StoryReportSummary>(
    reportsListUrl,
    'oldestReportedAt',
    { page: '1', size: '20', sort: 'oldestReportedAt', order: 'asc' },
    reportPage.parse,
  );
  const router = useRouter();

  return (
    <>
      <PageHeading
        title="신고 처리"
        help={
          <HelpTooltip label="신고 처리 도움말">
            미처리 신고가 있는 스토리를 오래 기다린 순서로 보입니다. 신고 설명은
            스토리를 열어 확인해 주세요.
          </HelpTooltip>
        }
      />
      {forbidden(query.error) ? (
        <p role="alert">신고를 볼 권한이 없습니다.</p>
      ) : (
        <QueryState
          skeleton={<TableSkeleton columns={6} />}
          pending={query.isPending}
          error={query.error}
          retry={query.refetch}
        />
      )}
      {query.data && !query.isError ? (
        <>
          <DataTable
            headers={[
              '스토리',
              '상태',
              '미처리',
              '사유별',
              '가장 오래된 접수 (KST)',
              {
                label: '경과',
                help: (
                  <HelpTooltip label="경과 도움말">
                    가장 오래된 미처리 신고부터 지금까지의 시간입니다. 12시간
                    이상 지나면 주황, 24시간 이상 지나면 빨강으로 보입니다.
                  </HelpTooltip>
                ),
              },
            ]}
            empty={!query.data.items.length}
            emptyContent="미처리 신고가 없습니다.">
            {query.data.items.map((row) => {
              const detail = `/moderation/reports/${row.story.storyId}`;

              return (
                <tr
                  key={row.story.storyId}
                  className="cursor-pointer"
                  onClick={(event) => {
                    if (!(event.target as Element).closest('a,button'))
                      router.push(detail);
                  }}>
                  <td className="max-w-72 truncate">
                    <TextLink href={detail}>{row.story.title}</TextLink>
                  </td>
                  <td>
                    <Status value={reportStoryState(row.story)} />
                  </td>
                  <td className="font-mono">{row.openReportCount}</td>
                  <td className="text-xs">
                    {Object.keys(reportReasons)
                      .map(
                        (code) =>
                          `${reportReasonLabel(code)} ${reasonCount(row.reasonCounts, code as keyof typeof reportReasons)}`,
                      )
                      .join(', ')}
                  </td>
                  <td>{dateTime(row.oldestReportedAt)}</td>
                  <td>
                    <Elapsed seconds={row.elapsedSeconds} />
                  </td>
                </tr>
              );
            })}
          </DataTable>
          <PageNavigation
            data={query.data}
            href={href}
            label="신고 처리 페이지"
          />
        </>
      ) : null}
    </>
  );
}

export function ReportDetailScreen({ storyId }: { storyId: string }) {
  const url = `/api/moderation/stories/${encodeURIComponent(storyId)}/reports`;
  const query = useApi<StoryReportDetail>(url, true, {
    parse: reportDetail.parse,
  });
  const d = query.data;
  const missing =
    query.error instanceof FetchError && query.error.status === 404;
  const resolve = useReportResolve({ detail: d, detailUrl: url });

  return (
    <>
      <Link
        href="/moderation/reports"
        className="mb-5 inline-block text-sm text-muted-foreground">
        ← 신고 처리 목록
      </Link>
      <PageHeading title="신고 상세">
        {d && !query.isError ? resolve.trigger : null}
      </PageHeading>
      {resolve.success ? (
        <SuccessNotice
          key={resolve.success.key}
          message={resolve.success.message}
        />
      ) : null}
      {missing ? (
        <p role="alert">스토리를 찾을 수 없습니다.</p>
      ) : forbidden(query.error) ? (
        <p role="alert">신고를 볼 권한이 없습니다.</p>
      ) : (
        <QueryState
          skeleton={<DetailSkeleton />}
          pending={query.isPending}
          error={query.error}
          retry={query.refetch}
        />
      )}
      {d && !query.isError ? (
        <>
          <div className="mb-5 flex flex-wrap items-center gap-3 text-sm">
            <TextLink href={`/stories/${d.story.storyId}`}>
              {d.story.title}
            </TextLink>
            <Status value={reportStoryState(d.story)} />
            <span>
              미처리 <span className="font-mono">{d.openReportCount}</span>건
            </span>
          </div>
          {d.truncated ? (
            <p role="note" className="mb-4 text-sm text-warning-foreground">
              신고가 200건을 넘어 접수가 오래된 200건만 보입니다. 처리하면
              보이지 않는 미처리 신고도 함께 처리됩니다.
            </p>
          ) : null}
          <DataTable
            headers={[
              '접수 시각 (KST)',
              '사유',
              '설명',
              '처리 결과',
              '처리 시각 (KST)',
            ]}
            empty={!d.reports.length}
            emptyContent="신고가 없습니다.">
            {d.reports.map((report, index) => (
              <tr key={`${report.reportedAt}-${index}`}>
                <td>{dateTime(report.reportedAt)}</td>
                <td>{reportReasonLabel(report.reason)}</td>
                <td className="max-w-xl break-words !whitespace-pre-wrap">
                  {report.detail ?? ''}
                </td>
                <td>{resolutionLabel(report.resolution)}</td>
                <td>{report.resolvedAt ? dateTime(report.resolvedAt) : ''}</td>
              </tr>
            ))}
          </DataTable>
        </>
      ) : null}
      {resolve.dialog}
    </>
  );
}
