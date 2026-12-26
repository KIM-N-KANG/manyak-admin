// @vitest-environment jsdom
import { createElement } from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { StoryReportDetail } from '@/features/moderation/reports';
import {
  ReportDetailScreen,
  ReportsScreen,
} from '@/features/moderation/reports-screen';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/moderation/reports',
  useRouter: () => ({ push: vi.fn() }),
}));

const storyId = '00000002-0000-4000-8000-000000000002';
const secret = '지어낸 신고 설명 KNK-2504-DETAIL-미노출';
const latest = '2026-12-17T03:00:00.654321Z';
let elapsedSeconds: number;
let client: QueryClient;
let detail: StoryReportDetail;
let requests: { url: string; method: string; body: unknown }[];
let post: () => Promise<Response>;
let get: (url: string) => Response;

function base(): StoryReportDetail {
  return {
    storyId,
    story: {
      storyId,
      title: '마지막 용의 계약',
      status: 'PUBLISHED',
      visibility: 'PUBLIC',
      takenDownAt: null,
      deletedAt: null,
    },
    openReportCount: 2,
    latestOpenReportedAt: latest,
    reports: [
      {
        reason: 'ETC',
        detail: secret,
        reportedAt: '2026-12-17T01:00:00.123456Z',
        resolution: null,
        resolvedAt: null,
      },
      {
        reason: 'INAPPROPRIATE',
        detail: null,
        reportedAt: latest,
        resolution: null,
        resolvedAt: null,
      },
    ],
    truncated: false,
  };
}

function memoryStorage(): Storage {
  const values = new Map<string, string>();

  return {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => void values.delete(key),
    setItem: (key, value) => void values.set(key, value),
  };
}

beforeEach(() => {
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  elapsedSeconds = 25 * 3600;
  detail = base();
  requests = [];
  post = async () =>
    Response.json({
      storyId,
      resolution: 'NO_VIOLATION',
      resolvedCount: 2,
      resolvedAt: '2026-12-17T04:00:00Z',
      takenDown: false,
      remainingOpenCount: 0,
    });
  get = (url) =>
    url.startsWith('/api/moderation/reports')
      ? Response.json({
          items: [
            {
              story: detail.story,
              openReportCount: 2,
              reasonCounts: { SPAM: 0, INAPPROPRIATE: 1, ETC: 1 },
              oldestReportedAt: '2026-12-16T01:00:00.123456Z',
              latestReportedAt: latest,
              elapsedSeconds,
            },
          ],
          page: 1,
          size: 20,
          totalElements: 1,
          totalPages: 1,
        })
      : Response.json(detail);
  vi.stubGlobal('localStorage', memoryStorage());
  vi.stubGlobal('sessionStorage', memoryStorage());
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const method = init.method ?? 'GET';

      requests.push({
        url,
        method,
        body: init.body ? JSON.parse(String(init.body)) : null,
      });

      return method === 'POST' ? post() : get(url);
    }),
  );
});
afterEach(() => {
  cleanup();
  client.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function draw(element: 'list' | 'detail' = 'detail') {
  return render(
    createElement(
      QueryClientProvider,
      { client },
      element === 'list'
        ? createElement(ReportsScreen)
        : createElement(ReportDetailScreen, { storyId }),
    ),
  );
}

async function open() {
  fireEvent.click(await screen.findByRole('button', { name: '신고 처리' }));

  const dialog = await screen.findByRole('dialog', { name: '신고 처리' });

  return {
    dialog,
    confirm: within(dialog).getByRole('button', {
      name: '처리',
    }) as HTMLButtonElement,
    radio: (name: string) =>
      within(dialog).getByRole('radio', { name }) as HTMLInputElement,
    memo: within(dialog).getByRole('textbox', {
      name: '처리 메모',
    }) as HTMLTextAreaElement,
  };
}

it('목록은 신고 설명 없이 상태, 사유별 수, 24시간 이상 배지를 보인다', async () => {
  draw('list');

  expect(await screen.findByText('마지막 용의 계약')).toBeTruthy();
  expect(screen.getByText('공개')).toBeTruthy();
  expect(
    screen.getByText('도배와 홍보 0, 부적절한 내용 1, 기타 1'),
  ).toBeTruthy();
  expect(screen.getByText('24시간 이상')).toBeTruthy();
  expect(document.body.textContent).not.toContain(secret);
  expect(requests[0].url).toBe(
    '/api/moderation/reports?page=1&size=20&sort=oldestReportedAt&order=asc',
  );
});

it('경과 도움말은 두 기준 시각을 포함해 설명한다', async () => {
  draw('list');
  fireEvent.focus(await screen.findByRole('button', { name: '경과 도움말' }));

  expect((await screen.findByRole('tooltip')).textContent).toBe(
    '가장 오래된 미처리 신고부터 지금까지의 시간입니다. 12시간 이상 지나면 주황, 24시간 이상 지나면 빨강으로 보입니다.',
  );
});

it.each([
  [43199, null],
  [43200, '12시간 이상'],
  [43201, '12시간 이상'],
  [86399, '12시간 이상'],
  [86400, '24시간 이상'],
  [86401, '24시간 이상'],
] as const)('경과 %i초에 해당하는 배지만 표시한다', async (seconds, badge) => {
  elapsedSeconds = seconds;
  draw('list');

  await screen.findByText('마지막 용의 계약');
  expect(
    screen.queryAllByText(/^(12|24)시간 이상$/).map((node) => node.textContent),
  ).toEqual(badge ? [badge] : []);
});

it.each(['list', 'detail'] as const)(
  '%s의 필수 값이 빠진 200 응답은 오류로 표시한다',
  async (view) => {
    get = () =>
      Response.json(
        view === 'list'
          ? { items: [{}], page: 1, size: 20, totalPages: 1, totalElements: 1 }
          : {
              ...detail,
              reports: [{ ...detail.reports[0], resolution: undefined }],
            },
      );
    draw(view);
    expect(await screen.findByText('데이터 불러오기 실패')).toBeTruthy();
    expect(screen.queryByRole('button', { name: '신고 처리' })).toBeNull();
  },
);

it('빈 목록과 403을 구분해 보인다', async () => {
  get = () =>
    Response.json({
      items: [],
      page: 1,
      size: 20,
      totalElements: 0,
      totalPages: 0,
    });
  draw('list');
  expect(await screen.findByText('미처리 신고가 없습니다.')).toBeTruthy();
  cleanup();
  client.clear();
  get = () => Response.json({ message: '권한 없음' }, { status: 403 });
  draw('list');
  expect(await screen.findByText('신고를 볼 권한이 없습니다.')).toBeTruthy();
});

it('상세에서만 신고 설명을 보이고 URL과 브라우저 저장소, console에 남기지 않는다', async () => {
  const log = vi.spyOn(console, 'log');
  const error = vi.spyOn(console, 'error');

  draw();
  expect(await screen.findByText(secret)).toBeTruthy();
  expect(screen.getAllByText('미처리')).toHaveLength(2);
  expect(window.location.href).not.toContain('KNK-2504');

  for (const storage of [localStorage, sessionStorage])
    for (let index = 0; index < storage.length; index++)
      expect(storage.getItem(storage.key(index)!)).not.toContain(secret);

  for (const spy of [log, error])
    expect(JSON.stringify(spy.mock.calls)).not.toContain(secret);
});

it('없는 스토리는 404 문구를, 미처리가 없으면 처리 버튼을 막는다', async () => {
  get = () => Response.json({ code: 'NOT_FOUND' }, { status: 404 });
  draw();
  expect(await screen.findByText('스토리를 찾을 수 없습니다.')).toBeTruthy();
  cleanup();
  client.clear();
  get = () =>
    Response.json({
      ...base(),
      openReportCount: 0,
      latestOpenReportedAt: null,
    });
  draw();

  const button = (await screen.findByRole('button', {
    name: '미처리 신고 없음',
  })) as HTMLButtonElement;

  expect(button.disabled).toBe(true);
});

it('truncated면 안내 문구를 보인다', async () => {
  detail.truncated = true;
  draw();
  expect(
    await screen.findByText(
      /신고가 200건을 넘어 접수가 오래된 200건만 보입니다/,
    ),
  ).toBeTruthy();
});

it('문제 없음 처리는 마이크로초 기준값 원문과 메모만 보내고 목록과 상세를 다시 받는다', async () => {
  draw();

  const { confirm, radio, memo } = await open();

  expect(confirm.disabled).toBe(true);
  expect(radio('공개 중단')).toBeTruthy();
  expect(radio('문제 없음')).toBeTruthy();
  fireEvent.click(radio('문제 없음'));
  fireEvent.change(memo, { target: { value: '   ' } });
  expect(confirm.disabled).toBe(true);
  fireEvent.change(memo, { target: { value: '  내용 확인  ' } });
  expect(confirm.disabled).toBe(false);
  fireEvent.click(confirm);
  expect(await screen.findByText('신고 2건을 처리했습니다.')).toBeTruthy();

  const sent = requests.filter((request) => request.method === 'POST');

  expect(sent).toHaveLength(1);
  expect(sent[0].url).toBe(
    `/api/moderation/stories/${storyId}/reports/resolve`,
  );
  expect(sent[0].body).toEqual({
    resolution: 'NO_VIOLATION',
    reportedUntil: latest,
    reason: '내용 확인',
  });
  await waitFor(() =>
    expect(
      requests.filter(
        (request) =>
          request.method === 'GET' &&
          request.url === `/api/moderation/stories/${storyId}/reports`,
      ),
    ).toHaveLength(2),
  );
});

it('결과를 바꾸면 공개 중단 사유 필드를 요청에서 뺀다', async () => {
  draw();

  const { dialog, confirm, radio, memo } = await open();

  fireEvent.click(radio('공개 중단'));
  fireEvent.click(within(dialog).getByRole('radio', { name: '기타' }));
  fireEvent.change(
    within(dialog).getByRole('textbox', { name: '소유자에게 보일 사유' }),
    { target: { value: '실존 인물 비방' } },
  );
  fireEvent.click(radio('문제 없음'));
  expect(within(dialog).queryByRole('radio', { name: '기타' })).toBeNull();
  fireEvent.change(memo, { target: { value: '확인' } });
  fireEvent.click(confirm);
  await screen.findByText('신고 2건을 처리했습니다.');
  expect(requests.find((request) => request.method === 'POST')!.body).toEqual({
    resolution: 'NO_VIOLATION',
    reportedUntil: latest,
    reason: '확인',
  });
});

it('처리 중에는 잠그고 두 번 눌러도 한 번만 보낸다', async () => {
  let release: (value: Response) => void = () => {};

  post = () => new Promise((done) => (release = done));
  draw();

  const { dialog, confirm, radio, memo } = await open();

  fireEvent.click(radio('공개 중단'));
  fireEvent.click(within(dialog).getByRole('radio', { name: '선정성' }));
  fireEvent.change(memo, { target: { value: '확인' } });
  fireEvent.click(confirm);
  fireEvent.click(confirm);
  await waitFor(() => expect(confirm.textContent).toBe('처리 중…'));
  expect(confirm.disabled).toBe(true);
  expect(memo.disabled).toBe(true);
  expect(requests.filter((request) => request.method === 'POST')).toHaveLength(
    1,
  );
  expect(requests.find((request) => request.method === 'POST')!.body).toEqual({
    resolution: 'TAKEN_DOWN',
    reportedUntil: latest,
    takedownReasonCode: 'SEXUAL_CONTENT',
    reason: '확인',
  });
  await act(async () =>
    release(
      Response.json({
        storyId,
        resolution: 'TAKEN_DOWN',
        resolvedCount: 0,
        resolvedAt: '2026-12-17T04:00:00Z',
        takenDown: false,
        remainingOpenCount: 1,
      }),
    ),
  );
  expect(
    await screen.findByText(
      '이미 처리된 신고입니다. 처리 뒤 새로 들어온 신고 1건이 남아 있습니다.',
    ),
  ).toBeTruthy();
});

it('이미 공개 중단된 스토리는 이미 적용됨 선택지와 안내를 보이고 takenDown false를 성공으로 보인다', async () => {
  detail.story.takenDownAt = '2026-12-16T00:00:00Z';
  post = async () =>
    Response.json({
      storyId,
      resolution: 'TAKEN_DOWN',
      resolvedCount: 2,
      resolvedAt: '2026-12-17T04:00:00Z',
      takenDown: false,
      remainingOpenCount: 0,
    });
  draw();

  const { dialog, confirm, radio, memo } = await open();

  fireEvent.click(radio('공개 중단 (이미 적용됨)'));
  expect(
    within(dialog).getByRole('button', { name: '공개 중단 사유 도움말' }),
  ).toBeTruthy();
  fireEvent.click(within(dialog).getByRole('radio', { name: '혐오 표현' }));
  fireEvent.change(memo, { target: { value: '추가 신고 확인' } });
  fireEvent.click(confirm);
  expect(await screen.findByText('신고 2건을 처리했습니다.')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
});

it('삭제된 스토리는 이미 삭제됨과 문제 없음만 보인다', async () => {
  detail.story.deletedAt = '2026-12-16T00:00:00Z';
  draw();

  const { dialog } = await open();

  expect(
    within(dialog)
      .getAllByRole('radio')
      .map((item) => (item as HTMLInputElement).value),
  ).toEqual(['STORY_DELETED', 'NO_VIOLATION']);
});

it.each([
  [
    409,
    { code: 'STORY_NOT_TAKEDOWNABLE' },
    '공개 중단할 수 없는 스토리입니다. 상세를 새로 불러왔습니다.',
  ],
  [
    409,
    { code: 'STORY_NOT_DELETED' },
    '삭제되지 않은 스토리입니다. 상세를 새로 불러왔습니다.',
  ],
  [404, {}, '스토리를 찾을 수 없습니다. 목록에서 다시 확인해 주세요.'],
  [400, { code: 'INVALID_REQUEST' }, '입력값을 확인해 주세요.'],
  [403, {}, '신고를 처리할 권한이 없습니다.'],
  [
    200,
    { resolvedCount: 2 },
    '신고를 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.',
  ],
  [
    200,
    { status: 400, code: 'INVALID_REQUEST' },
    '신고를 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.',
  ],
  [500, {}, '신고를 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.'],
])(
  '%s 실패는 대화상자와 입력을 유지하고 문구를 보인다',
  async (status, body, message) => {
    post = async () => Response.json(body, { status });
    draw();

    const { dialog, radio, memo, confirm } = await open();

    fireEvent.click(radio('문제 없음'));
    fireEvent.change(memo, { target: { value: '메모 유지' } });
    fireEvent.click(confirm);
    expect(await within(dialog).findByText(message)).toBeTruthy();
    expect(radio('문제 없음').checked).toBe(true);
    expect(memo.value).toBe('메모 유지');
    expect(
      screen.queryByText(/처리했습니다|이미 처리된 신고입니다/),
    ).toBeNull();

    if (status !== 409)
      expect(requests.filter(({ method }) => method === 'GET')).toHaveLength(1);

    expect(confirm.disabled).toBe(false);
  },
);
