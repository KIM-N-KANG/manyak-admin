import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import {
  availableResolutions,
  elapsed,
  emptyResolveForm,
  reasonCount,
  reportDetail,
  reportPage,
  reportResult,
  type ReportStory,
  reportStoryState,
  resolveBody,
  resolvedMessage,
  resolveErrorMessage,
  resolveFormProblem,
} from '@/features/moderation/reports';
import { deletedStories, stories } from '@/fixtures/entities';
import { moderationRoute } from '@/fixtures/moderation-route';
import {
  microseconds,
  microTime,
  resetStoryReports,
  storyReports,
} from '@/fixtures/story-reports';

const base = 'https://admin.example';
const snapshot = [...stories, ...deletedStories].map((story) =>
  structuredClone(story),
);

function call(path: string, body?: unknown) {
  return moderationRoute(
    new Request(`${base}/api${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
  );
}

async function detail(storyId: string) {
  const response = await call(`/moderation/stories/${storyId}/reports`);

  return {
    status: response.status,
    body: response.status === 200 ? await response.json() : null,
  };
}

function resolve(storyId: string, body: Record<string, unknown>) {
  return call(`/moderation/stories/${storyId}/reports/resolve`, {
    reason: '고정 데이터 처리 메모',
    ...body,
  });
}

beforeEach(() => {
  vi.stubEnv('ADMIN_DATA_SOURCE', 'fixture');
  vi.stubEnv('VERCEL_ENV', 'preview');
  resetStoryReports();
});
afterEach(() => {
  [...stories, ...deletedStories].forEach((story, index) =>
    Object.assign(story, structuredClone(snapshot[index])),
  );
  vi.unstubAllEnvs();
});

const story = (overrides: Partial<ReportStory> = {}): ReportStory => ({
  storyId: stories[1].storyId,
  title: '제목',
  status: 'PUBLISHED',
  visibility: 'PUBLIC',
  takenDownAt: null,
  deletedAt: null,
  ...overrides,
});

it('목록은 스토리 단위로 오래 기다린 순이고 신고 설명을 싣지 않는다', async () => {
  const response = await call(
    '/moderation/reports?page=1&size=20&sort=oldestReportedAt&order=asc',
  );
  const page = reportPage.parse(await response.json());

  expect(response.status).toBe(200);
  expect(page).toMatchObject({ page: 1, size: 20 });
  expect(
    page.items.map((item: { elapsedSeconds: number }) => item.elapsedSeconds),
  ).toEqual(
    page.items
      .map((item: { elapsedSeconds: number }) => item.elapsedSeconds)
      .toSorted((a: number, b: number) => b - a),
  );
  expect(JSON.stringify(page)).not.toContain('고정 데이터 예시 설명');
  expect(page.items).not.toContainEqual(
    expect.objectContaining({ detail: expect.anything() }),
  );

  const first = page.items.find(
    (item: { story: { storyId: string } }) =>
      item.story.storyId === stories[1].storyId,
  );

  expect(first).toMatchObject({
    openReportCount: 3,
    reasonCounts: { SPAM: 1, INAPPROPRIATE: 1, ETC: 1 },
  });
  expect(first?.latestReportedAt).toMatch(/\.\d{6}Z$/);
  expect(first?.elapsedSeconds).toBeGreaterThan(24 * 3600);
});

it('상세는 처리된 신고를 포함해 접수 순이고 마이크로초 기준값과 스토리 상태를 준다', async () => {
  const { status, body } = await detail(stories[1].storyId);

  expect(status).toBe(200);
  expect(reportDetail.parse(body).reports.at(-1)?.resolution).toBeNull();
  expect(body.story).toMatchObject({
    storyId: stories[1].storyId,
    status: 'PUBLISHED',
    deletedAt: null,
  });
  expect(body.reports).toHaveLength(4);
  expect(body.reports[0].resolution).toBe('NO_VIOLATION');
  expect(body.openReportCount).toBe(3);
  expect(body.latestOpenReportedAt).toBe(body.reports.at(-1).reportedAt);
  expect(body.latestOpenReportedAt).toMatch(/\.\d{6}Z$/);
  expect(body.truncated).toBe(false);
  expect((await detail('00000000-0000-4000-8000-000000000000')).status).toBe(
    404,
  );
  expect((await detail('bad')).status).toBe(400);
});

it('공개 중단 처리는 기준 시각 이하만 닫고 다시 보내면 0건이다', async () => {
  const { body } = await detail(stories[1].storyId);
  const until = body.reports[2].reportedAt;
  const first = await resolve(stories[1].storyId, {
    resolution: 'TAKEN_DOWN',
    reportedUntil: until,
    takedownReasonCode: 'SEXUAL_CONTENT',
  });

  expect(await first.json()).toMatchObject({
    resolution: 'TAKEN_DOWN',
    resolvedCount: 2,
    takenDown: true,
    remainingOpenCount: 1,
  });
  expect(stories[1].takenDownAt).toBeTruthy();

  const again = await resolve(stories[1].storyId, {
    resolution: 'TAKEN_DOWN',
    reportedUntil: until,
    takedownReasonCode: 'SEXUAL_CONTENT',
  });

  expect(again.status).toBe(200);
  expect(await again.json()).toMatchObject({
    resolvedCount: 0,
    takenDown: false,
    remainingOpenCount: 1,
  });
});

it('이미 공개 중단된 스토리의 공개 중단은 신고만 닫고 takenDown false다', async () => {
  stories[1].takenDownAt = '2026-12-16T00:00:00Z';

  const { body } = await detail(stories[1].storyId);
  const response = await resolve(stories[1].storyId, {
    resolution: 'TAKEN_DOWN',
    reportedUntil: body.latestOpenReportedAt,
    takedownReasonCode: 'HATE_SPEECH',
  });

  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    resolvedCount: 3,
    takenDown: false,
    remainingOpenCount: 0,
  });
  expect(stories[1].takenDownAt).toBe('2026-12-16T00:00:00Z');
});

it('공개 중단할 수 없는 스토리와 삭제되지 않은 스토리는 구분 코드로 409다', async () => {
  const until = microTime(Date.now());

  for (const id of [stories[0].storyId, deletedStories[0].storyId]) {
    const response = await resolve(id, {
      resolution: 'TAKEN_DOWN',
      reportedUntil: until,
      takedownReasonCode: 'SEXUAL_CONTENT',
    });

    expect(response.status).toBe(409);
    expect((await response.json()).code).toBe('STORY_NOT_TAKEDOWNABLE');
  }

  const notDeleted = await resolve(stories[2].storyId, {
    resolution: 'STORY_DELETED',
    reportedUntil: until,
  });

  expect(notDeleted.status).toBe(409);
  expect((await notDeleted.json()).code).toBe('STORY_NOT_DELETED');
  expect(
    storyReports().filter(
      (report) =>
        [stories[0].storyId, stories[2].storyId].includes(report.storyId) &&
        report.resolution !== null,
    ),
  ).toHaveLength(0);

  const deleted = await resolve(deletedStories[0].storyId, {
    resolution: 'STORY_DELETED',
    reportedUntil: until,
  });

  expect(await deleted.json()).toMatchObject({
    resolution: 'STORY_DELETED',
    resolvedCount: 2,
    takenDown: false,
  });
});

it('공개 중단 API로 내려도 그 스토리의 미처리 신고를 공개 중단으로 닫는다', async () => {
  const response = await call(
    `/moderation/stories/${stories[4].storyId}/takedown`,
    { reasonCode: 'SEXUAL_CONTENT' },
  );

  expect(response.status).toBe(200);

  const { body } = await detail(stories[4].storyId);

  expect(body.openReportCount).toBe(0);
  expect(body.latestOpenReportedAt).toBeNull();
  expect(
    body.reports.every(
      (report: { resolution: string }) => report.resolution === 'TAKEN_DOWN',
    ),
  ).toBe(true);
});

it('고정 데이터 BFF는 생성 스키마와 서버와 같은 교차 조건으로 잘못된 처리 본문을 400으로 거절한다', async () => {
  const until = microTime(Date.now());

  for (const body of [
    {
      resolution: 'NO_VIOLATION',
      reportedUntil: until,
      reason: '확인',
      takedownReasonCode: 'ETC',
    },
    { resolution: 'TAKEN_DOWN', reportedUntil: until, reason: '확인' },
    {
      resolution: 'TAKEN_DOWN',
      reportedUntil: until,
      reason: '확인',
      takedownReasonCode: 'ETC',
      takedownReasonDetail: ' ',
    },
    {
      resolution: 'TAKEN_DOWN',
      reportedUntil: until,
      reason: '확인',
      takedownReasonCode: 'HATE_SPEECH',
      takedownReasonDetail: '사유',
    },
    { resolution: 'NO_VIOLATION', reportedUntil: until, reason: ' ' },
  ])
    expect((await resolve(stories[1].storyId, body)).status).toBe(400);
});

it('기타 사유 100자와 메모 500자의 UTF-16 경계를 화면과 BFF가 같이 적용한다', async () => {
  const form = {
    ...emptyResolveForm,
    resolution: 'TAKEN_DOWN',
    takedownReason: 'ETC',
    takedownDetail: '😀'.repeat(50),
    memo: '😀'.repeat(250),
  } as const;
  const id = stories[1].storyId;
  const { body } = await detail(id);

  for (const field of ['memo', 'takedownDetail'] as const) {
    const over = { ...form, [field]: form[field] + '가' };

    expect(resolveFormProblem(over)).toBe(field);
    expect(
      (await resolve(id, resolveBody(over, body.latestOpenReportedAt))).status,
    ).toBe(400);
  }

  expect(resolveFormProblem(form)).toBeNull();

  const result = await resolve(
    id,
    resolveBody(form, body.latestOpenReportedAt),
  );

  expect(result.status).toBe(200);
  expect(reportResult.parse(await result.json()).resolvedCount).toBe(3);
});

it('운영 fixture와 외부 출처 처리 요청을 차단한다', async () => {
  const external = await moderationRoute(
    new Request(
      `${base}/api/moderation/stories/${stories[1].storyId}/reports/resolve`,
      {
        method: 'POST',
        headers: {
          Origin: 'https://evil.example',
          'Content-Type': 'application/json',
        },
        body: '{}',
      },
    ),
  );

  expect(external.status).toBe(403);
  vi.stubEnv('VERCEL_ENV', 'production');
  expect((await call('/moderation/reports')).status).toBe(503);
});

it('마이크로초 문자열은 밀리초로 잘리지 않고 비교된다', () => {
  expect(microseconds('2026-12-17T03:00:00.654321Z')).toBe(
    Date.parse('2026-12-17T03:00:00.654Z') * 1000 + 321,
  );
  expect(microseconds('2026-12-17T03:00:00.6543219Z')).toBe(
    microseconds('2026-12-17T03:00:00.654321Z'),
  );
  expect(microseconds('2026-12-17T03:00:00Z')).toBe(
    Date.parse('2026-12-17T03:00:00Z') * 1000,
  );
});

it('요청 본문은 reportedUntil 원문을 싣고 고른 결과에 맞지 않는 사유 필드를 뺀다', () => {
  const until = '2026-12-17T03:00:00.654321Z';
  const form = {
    resolution: 'TAKEN_DOWN' as const,
    takedownReason: 'ETC' as const,
    takedownDetail: '  실존 인물 비방  ',
    memo: '  확인  ',
  };

  expect(resolveBody(form, until)).toEqual({
    resolution: 'TAKEN_DOWN',
    reportedUntil: until,
    takedownReasonCode: 'ETC',
    takedownReasonDetail: '실존 인물 비방',
    reason: '확인',
  });
  expect(
    resolveBody({ ...form, takedownReason: 'HATE_SPEECH' }, until),
  ).toEqual({
    resolution: 'TAKEN_DOWN',
    reportedUntil: until,
    takedownReasonCode: 'HATE_SPEECH',
    reason: '확인',
  });

  for (const resolution of ['NO_VIOLATION', 'STORY_DELETED'] as const)
    expect(resolveBody({ ...form, resolution }, until)).toEqual({
      resolution,
      reportedUntil: until,
      reason: '확인',
    });
});

it('입력 검증은 결과, 공개 중단 사유, 기타 사유, 메모 순서로 막는다', () => {
  expect(resolveFormProblem(emptyResolveForm)).toBe('resolution');
  expect(
    resolveFormProblem({ ...emptyResolveForm, resolution: 'TAKEN_DOWN' }),
  ).toBe('takedownReason');
  expect(
    resolveFormProblem({
      ...emptyResolveForm,
      resolution: 'TAKEN_DOWN',
      takedownReason: 'ETC',
      takedownDetail: '   ',
    }),
  ).toBe('takedownDetail');
  expect(
    resolveFormProblem({
      ...emptyResolveForm,
      resolution: 'TAKEN_DOWN',
      takedownReason: 'ETC',
      takedownDetail: 'x'.repeat(101),
      memo: '확인',
    }),
  ).toBe('takedownDetail');
  expect(
    resolveFormProblem({
      ...emptyResolveForm,
      resolution: 'TAKEN_DOWN',
      takedownReason: 'ETC',
      takedownDetail: 'x'.repeat(100),
      memo: '확인',
    }),
  ).toBeNull();
  expect(
    resolveFormProblem({
      ...emptyResolveForm,
      resolution: 'NO_VIOLATION',
      memo: '   ',
    }),
  ).toBe('memo');
  expect(
    resolveFormProblem({
      ...emptyResolveForm,
      resolution: 'NO_VIOLATION',
      memo: 'x'.repeat(501),
    }),
  ).toBe('memo');
  expect(
    resolveFormProblem({
      ...emptyResolveForm,
      resolution: 'NO_VIOLATION',
      memo: '확인',
    }),
  ).toBeNull();
});

it('상태 문구와 처리 선택지를 한 함수로 정한다', () => {
  expect(reportStoryState(story())).toBe('공개');
  expect(reportStoryState(story({ visibility: 'PRIVATE' }))).toBe('비공개');
  expect(reportStoryState(story({ status: 'DRAFT' }))).toBe('비공개');
  expect(reportStoryState(story({ takenDownAt: '2026-12-17T00:00:00Z' }))).toBe(
    '공개 중단',
  );
  expect(
    reportStoryState(
      story({
        takenDownAt: '2026-12-17T00:00:00Z',
        deletedAt: '2026-12-17T01:00:00Z',
      }),
    ),
  ).toBe('삭제');
  expect(availableResolutions(story())).toEqual(['TAKEN_DOWN', 'NO_VIOLATION']);
  expect(
    availableResolutions(story({ takenDownAt: '2026-12-17T00:00:00Z' })),
  ).toEqual(['TAKEN_DOWN', 'NO_VIOLATION']);
  expect(
    availableResolutions(story({ deletedAt: '2026-12-17T00:00:00Z' })),
  ).toEqual(['STORY_DELETED', 'NO_VIOLATION']);
});

it('경과는 12시간과 24시간에서 강조 단계를 바꾼다', () => {
  expect(elapsed(59)).toEqual({ text: '0분', level: 'normal' });
  expect(elapsed(12 * 3600 - 1)).toEqual({
    text: '11시간 59분',
    level: 'normal',
  });
  expect(elapsed(12 * 3600).level).toBe('warning');
  expect(elapsed(24 * 3600)).toEqual({ text: '1일 0시간', level: 'danger' });
});

it('처리 결과와 실패 문구를 정한다', () => {
  expect(resolvedMessage({ resolvedCount: 0, remainingOpenCount: 0 })).toBe(
    '이미 처리된 신고입니다.',
  );
  expect(resolvedMessage({ resolvedCount: 2, remainingOpenCount: 1 })).toBe(
    '신고 2건을 처리했습니다. 처리 뒤 새로 들어온 신고 1건이 남아 있습니다.',
  );
  expect(resolveErrorMessage(409, { code: 'STORY_NOT_TAKEDOWNABLE' })).toBe(
    '공개 중단할 수 없는 스토리입니다. 상세를 새로 불러왔습니다.',
  );
  expect(resolveErrorMessage(409, { code: 'STORY_NOT_DELETED' })).toBe(
    '삭제되지 않은 스토리입니다. 상세를 새로 불러왔습니다.',
  );
  expect(resolveErrorMessage(409, { code: 'CONFLICT' })).toBe(
    '처리할 수 없는 상태의 스토리입니다. 상세를 새로 불러왔습니다.',
  );
  expect(resolveErrorMessage(404, null)).toContain('스토리를 찾을 수 없습니다');
  expect(resolveErrorMessage(403, null)).toBe('신고를 처리할 권한이 없습니다.');
  expect(resolveErrorMessage(500, null)).toBe(
    '신고를 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.',
  );
});

it('사유별 신고 수 맵에 빠진 사유는 0으로 본다', () => {
  expect(reasonCount({ SPAM: 2 }, 'SPAM')).toBe(2);
  expect(reasonCount({ SPAM: 2 }, 'INAPPROPRIATE')).toBe(0);
  expect(reasonCount({}, 'ETC')).toBe(0);
});

it.each([
  { resolution: null },
  { resolution: undefined },
  { reportedUntil: null },
  { reportedUntil: undefined },
  { reason: null },
  { reason: undefined },
  { resolution: 'TAKEN_DOWN', takedownReasonCode: null },
  {
    resolution: 'TAKEN_DOWN',
    takedownReasonCode: 'ETC',
    takedownReasonDetail: null,
  },
])(
  '고정 데이터 처리는 서버와 같이 %j를 400으로 거절하고 신고를 닫지 않는다',
  async (override) => {
    const storyId = stories[1].storyId;
    const before = await detail(storyId);
    const response = await resolve(storyId, {
      resolution: 'NO_VIOLATION',
      reportedUntil: before.body.latestOpenReportedAt,
      ...override,
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      status: 400,
      code: 'BAD_REQUEST',
    });
    expect((await detail(storyId)).body.openReportCount).toBe(
      before.body.openReportCount,
    );
  },
);

it('고정 데이터 처리는 서버와 같이 사유 분류와 상세의 null을 생략으로 본다', async () => {
  const storyId = stories[1].storyId;
  const { body } = await detail(storyId);
  const response = await resolve(storyId, {
    resolution: 'NO_VIOLATION',
    reportedUntil: body.latestOpenReportedAt,
    takedownReasonCode: null,
    takedownReasonDetail: null,
  });

  expect(response.status).toBe(200);
  expect((await detail(storyId)).body.openReportCount).toBe(0);
});
