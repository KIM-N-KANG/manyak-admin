import type { Story } from '@/features/stories/types';
import { deletedStories, stories } from '@/fixtures/entities';

export interface FixtureReport {
  storyId: string;
  reason: 'SPAM' | 'INAPPROPRIATE' | 'ETC';
  detail: string | null;
  reportedAt: string;
  resolution: 'TAKEN_DOWN' | 'NO_VIOLATION' | 'STORY_DELETED' | null;
  resolvedAt: string | null;
}

/**
 * 시각을 서버처럼 마이크로초 여섯 자리 ISO 문자열로 만든다.
 * @param milliseconds 기준 시각의 epoch 밀리초
 * @param micro 밀리초 아래 마이크로초 세 자리
 * @returns 마이크로초까지 쓴 UTC 문자열
 */
export function microTime(milliseconds: number, micro = 0) {
  return new Date(milliseconds)
    .toISOString()
    .replace('Z', `${String(micro).padStart(3, '0')}Z`);
}

/**
 * 마이크로초 ISO 문자열을 비교 가능한 epoch 마이크로초로 바꾼다. 더 세밀한 자리는 서버처럼 버린다.
 * @param value ISO 8601 시각 문자열
 * @returns epoch 마이크로초
 */
export function microseconds(value: string) {
  const match = /^(.+?)(?:\.(\d+))?(Z|[+-]\d{2}:\d{2})$/.exec(value);

  if (!match) return NaN;

  const fraction = (match[2] ?? '').padEnd(6, '0').slice(0, 6);

  return Date.parse(`${match[1]}${match[3]}`) * 1000 + Number(fraction || '0');
}

/**
 * 지금 시각 기준으로 경과 단계가 고루 보이는 신고 행을 만든다. 신고 설명은 모두 지어낸 문장이고 실제 회원 신고 원문을 넣지 않는다.
 * @returns 처리된 행과 미처리 행
 */
function seed(): FixtureReport[] {
  const now = Date.now();
  const hoursAgo = (hours: number, micro: number) =>
    microTime(now - hours * 3600 * 1000, micro);
  const rows: [Story, FixtureReport['reason'], string | null, number][] = [
    [
      stories[1],
      'INAPPROPRIATE',
      '고정 데이터 예시 설명: 장면 묘사가 과하다는 가상의 신고입니다.',
      30,
    ],
    [
      stories[1],
      'ETC',
      '고정 데이터 예시 설명: 다른 작품과 문장이 비슷하다는 가상의 신고입니다.',
      26,
    ],
    [stories[1], 'SPAM', null, 3],
    [
      stories[4],
      'SPAM',
      '고정 데이터 예시 설명: 같은 홍보 문구가 반복된다는 가상의 신고입니다.',
      13,
    ],
    [stories[4], 'INAPPROPRIATE', null, 12.5],
    [
      stories[2],
      'ETC',
      '고정 데이터 예시 설명: 소개 문구가 내용과 다르다는 가상의 신고입니다.',
      2,
    ],
    [stories[0], 'INAPPROPRIATE', null, 5],
    [deletedStories[0], 'SPAM', null, 20],
    [
      deletedStories[0],
      'ETC',
      '고정 데이터 예시 설명: 삭제 전 확인을 요청한 가상의 신고입니다.',
      18,
    ],
    [stories[5], 'INAPPROPRIATE', null, 40],
  ];

  return [
    {
      storyId: stories[1].storyId,
      reason: 'SPAM',
      detail: '고정 데이터 예시 설명: 이미 처리된 가상의 신고입니다.',
      reportedAt: hoursAgo(72, 101),
      resolution: 'NO_VIOLATION',
      resolvedAt: hoursAgo(70, 0),
    },
    ...rows.map(([story, reason, detail, hours], index) => ({
      storyId: story.storyId,
      reason,
      detail,
      reportedAt: hoursAgo(hours, 123 + index),
      resolution: null,
      resolvedAt: null,
    })),
  ];
}

// 라우트 번들마다 모듈이 따로 올라와도 공개 중단과 신고 처리가 같은 신고 행을 보도록 전역에 둔다.
const fixtureGlobal = globalThis as typeof globalThis & {
  manyakStoryReports?: FixtureReport[];
};

/**
 * 고정 데이터 신고 행을 돌려준다.
 * @returns 모든 BFF가 함께 쓰는 신고 행 배열
 */
export function storyReports() {
  return (fixtureGlobal.manyakStoryReports ??= seed());
}

/**
 * 테스트와 미리보기에서 신고 행을 처음 상태로 되돌린다.
 * @returns 새로 만든 신고 행 배열
 */
export function resetStoryReports() {
  fixtureGlobal.manyakStoryReports = seed();

  return fixtureGlobal.manyakStoryReports;
}

/**
 * 스토리의 미처리 신고 가운데 기준 시각 이하를 결과로 닫는다. 공개 중단 API의 자동 종결도 이 함수를 쓴다.
 * @param storyId 스토리 공개 식별자
 * @param resolution 처리 결과
 * @param until 기준 시각, 없으면 미처리 전부
 * @returns 닫은 행 수
 */
export function closeStoryReports(
  storyId: string,
  resolution: NonNullable<FixtureReport['resolution']>,
  until?: string,
) {
  const limit = until === undefined ? Infinity : microseconds(until);
  const resolvedAt = microTime(Date.now());
  let count = 0;

  for (const report of storyReports()) {
    if (
      report.storyId !== storyId ||
      report.resolution !== null ||
      microseconds(report.reportedAt) > limit
    )
      continue;

    report.resolution = resolution;
    report.resolvedAt = resolvedAt;
    count += 1;
  }

  return { count, resolvedAt };
}
