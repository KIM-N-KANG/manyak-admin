import { bffError } from '@/api/bff-error';
import { canTakeDown } from '@/features/stories/takedown';
import type { Story } from '@/features/stories/types';
import { deletedStories, stories } from '@/fixtures/entities';
import { paginate } from '@/fixtures/query';

import {
  closeStoryReports,
  type FixtureReport,
  microseconds,
  storyReports,
} from './story-reports';

const reportPath = /^\/moderation\/stories\/([^/]+)\/reports(\/resolve)?$/;

/**
 * 고정 데이터 BFF가 처리할 신고 처리 경로인지 판정한다.
 * @param path `/api`를 뺀 BFF 경로
 * @returns 신고 목록, 상세, 처리 경로면 true
 */
export function isStoryReportPath(path: string) {
  return path === '/moderation/reports' || reportPath.test(path);
}

/**
 * 신고 대상 스토리를 서버 응답의 story 구조로 바꾼다.
 * @param story 고정 데이터 스토리
 * @returns 목록과 상세가 함께 쓰는 story 객체
 */
function reportStory(story: Story) {
  return {
    storyId: story.storyId,
    title: story.title,
    status: 'PUBLISHED' as const,
    visibility: story.visibility,
    takenDownAt: story.takenDownAt,
    deletedAt: story.deletedAt,
  };
}

/**
 * 같은 마이크로초 문자열 배열에서 가장 이른 값과 늦은 값을 고른다.
 * @param values 접수 시각 문자열
 * @returns 원문 그대로의 가장 이른 값과 늦은 값
 */
function bounds(values: string[]) {
  const sorted = values.toSorted((a, b) => microseconds(a) - microseconds(b));

  return { oldest: sorted[0], latest: sorted.at(-1)! };
}

/**
 * 서버 공통 오류 형식으로 409와 구분 코드를 돌려준다.
 * @param request 원래 요청
 * @param code 409 구분 코드
 * @param message 오류 문구
 * @returns 409 응답
 */
function conflict(request: Request, code: string, message: string) {
  return Response.json(
    {
      timestamp: new Date().toISOString(),
      status: 409,
      code,
      message,
      path: new URL(request.url).pathname,
      details: [],
    },
    { status: 409 },
  );
}

/**
 * 생성 Zod 검증을 통과한 신고 처리 요청을 고정 데이터로 처리한다. 신고 설명은 상세 응답에만 싣고 로그에 남기지 않는다.
 * @param request 원래 요청
 * @param path `/api`를 뺀 BFF 경로
 * @param body 검증한 JSON 본문 문자열
 * @returns 서버 계약과 같은 모양의 응답
 */
export function storyReportsFixture(
  request: Request,
  path: string,
  body: string | undefined,
) {
  const all = [...stories, ...deletedStories];

  if (path === '/moderation/reports') {
    const query = new URL(request.url).searchParams;
    const groups = new Map<string, FixtureReport[]>();

    for (const report of storyReports())
      if (report.resolution === null)
        groups.set(report.storyId, [
          ...(groups.get(report.storyId) ?? []),
          report,
        ]);

    const now = Date.now() * 1000;
    const sign = query.get('order') === 'desc' ? -1 : 1;
    const items = [...groups.entries()]
      .flatMap(([storyId, open]) => {
        const story = all.find((item) => item.storyId === storyId);

        if (!story) return [];

        const { oldest, latest } = bounds(open.map((row) => row.reportedAt));

        return [
          {
            story: reportStory(story),
            openReportCount: open.length,
            reasonCounts: {
              SPAM: open.filter((row) => row.reason === 'SPAM').length,
              INAPPROPRIATE: open.filter(
                (row) => row.reason === 'INAPPROPRIATE',
              ).length,
              ETC: open.filter((row) => row.reason === 'ETC').length,
            },
            oldestReportedAt: oldest,
            latestReportedAt: latest,
            elapsedSeconds: Math.floor((now - microseconds(oldest)) / 1e6),
          },
        ];
      })
      .toSorted(
        (a, b) =>
          sign *
            (microseconds(a.oldestReportedAt) -
              microseconds(b.oldestReportedAt)) ||
          a.story.storyId.localeCompare(b.story.storyId),
      );

    return Response.json(paginate(items, query));
  }

  const [, id, resolve] = reportPath.exec(path)!;
  const story = all.find((item) => item.storyId === decodeURIComponent(id));

  if (!story) return bffError(request, 404, '스토리를 찾을 수 없습니다.');

  const rows = storyReports()
    .filter((report) => report.storyId === story.storyId)
    .toSorted(
      (a, b) => microseconds(a.reportedAt) - microseconds(b.reportedAt),
    );
  const open = rows.filter((report) => report.resolution === null);

  if (!resolve)
    return Response.json({
      storyId: story.storyId,
      story: reportStory(story),
      openReportCount: open.length,
      latestOpenReportedAt: open.length
        ? bounds(open.map((row) => row.reportedAt)).latest
        : null,
      reports: rows.slice(0, 200).map(({ storyId: _storyId, ...row }) => row),
      truncated: rows.length > 200,
    });

  // 생성 Zod는 서버 OpenAPI대로 필수 필드의 null을 통과시킨다. 서버 서비스와 같이 여기서 거절한다.
  const parsed = JSON.parse(body!) as {
    resolution?: FixtureReport['resolution'];
    reportedUntil?: string | null;
    takedownReasonCode?: string | null;
    takedownReasonDetail?: string | null;
    reason?: string | null;
  };
  const code = parsed.takedownReasonCode ?? null;
  const detail = parsed.takedownReasonDetail ?? null;

  // 서버 서비스(StoryReportResolutionService.validate)와 같이 필수 값의 null·누락·공백과 OpenAPI에 없는 교차 조건을 400으로 거절한다.
  if (
    !parsed.resolution ||
    !parsed.reportedUntil ||
    !parsed.reason?.trim() ||
    parsed.reason.length > 500 ||
    (parsed.resolution === 'TAKEN_DOWN') !== (code !== null) ||
    (code === 'ETC' ? !detail?.trim() || detail.length > 100 : detail !== null)
  )
    return bffError(request, 400, '신고 처리 요청이 올바르지 않습니다.');

  const input = {
    resolution: parsed.resolution,
    reportedUntil: parsed.reportedUntil,
  };
  let takenDown = false;

  if (input.resolution === 'TAKEN_DOWN') {
    if (story.deletedAt || (!story.takenDownAt && !canTakeDown(story)))
      return conflict(
        request,
        'STORY_NOT_TAKEDOWNABLE',
        '공개 중단할 수 없는 스토리입니다.',
      );

    if (!story.takenDownAt) {
      story.visibility = 'PRIVATE';
      story.takenDownAt = new Date().toISOString();
      story.takedownReason = code;
      story.takedownReasonDetail = detail;
      takenDown = true;
    }
  }

  if (input.resolution === 'STORY_DELETED' && !story.deletedAt)
    return conflict(
      request,
      'STORY_NOT_DELETED',
      '삭제되지 않은 스토리입니다.',
    );

  const { count, resolvedAt } = closeStoryReports(
    story.storyId,
    input.resolution,
    input.reportedUntil,
  );

  return Response.json({
    storyId: story.storyId,
    resolution: input.resolution,
    resolvedCount: count,
    resolvedAt,
    takenDown,
    remainingOpenCount: storyReports().filter(
      (report) =>
        report.storyId === story.storyId && report.resolution === null,
    ).length,
  });
}
