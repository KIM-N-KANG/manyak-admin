import type { z } from 'zod';

import {
  OpenReportsResponse,
  resolveReportsBodyReasonMax,
  resolveReportsBodyTakedownReasonDetailMax,
  ResolveReportsResponse,
  StoryReportsResponse,
} from '@/api/generated/zod/admin';
import { type TakedownReason } from '@/features/stories/takedown';

// 서버 문서에는 성공 응답의 required가 없다. 화면에서 읽는 키의 누락과 명시적인 null을 구분한다.
const summary = OpenReportsResponse.shape.items.unwrap().element;

export const reportPage = OpenReportsResponse.required().extend({
  items: summary
    .required()
    .extend({
      story: summary.shape.story.unwrap().required(),
    })
    .array(),
});
export const reportDetail = StoryReportsResponse.required().extend({
  story: StoryReportsResponse.shape.story.unwrap().required(),
  reports: StoryReportsResponse.shape.reports
    .unwrap()
    .element.required()
    .array(),
});
export const reportResult = ResolveReportsResponse.required();

export type StoryReportsPage = z.infer<typeof reportPage>;
export type StoryReportSummary = StoryReportsPage['items'][number];
export type StoryReportDetail = z.infer<typeof reportDetail>;
/** 목록과 상세가 함께 쓰는 신고 대상 스토리 형태다. */
export type ReportStory = StoryReportDetail['story'];
export type StoryReport = StoryReportDetail['reports'][number];

export const reportReasons = {
  SPAM: '도배와 홍보',
  INAPPROPRIATE: '부적절한 내용',
  ETC: '기타',
} as const;

export const resolutions = {
  TAKEN_DOWN: '공개 중단',
  NO_VIOLATION: '문제 없음',
  STORY_DELETED: '이미 삭제됨',
} as const;
export type Resolution = keyof typeof resolutions;

/**
 * 신고 사유 코드를 앱 신고 화면과 같은 표시 이름으로 바꾼다.
 * @param code 신고 사유 코드
 * @returns 표시 이름, 모르는 코드는 코드 그대로
 */
export function reportReasonLabel(code: string) {
  return (reportReasons as Record<string, string>)[code] ?? code;
}

/**
 * 사유별 미처리 신고 수를 읽는다. 서버 OpenAPI는 사유 코드를 키로 한 맵이라 빠진 키는 0으로 본다.
 * @param counts 목록 응답의 reasonCounts
 * @param code 신고 사유 코드
 * @returns 해당 사유의 미처리 신고 수
 */
export function reasonCount(
  counts: Record<string, number>,
  code: keyof typeof reportReasons,
) {
  return counts[code] ?? 0;
}

/**
 * 처리 결과 코드를 표시 이름으로 바꾼다.
 * @param code 처리 결과 코드, 미처리면 null
 * @returns 표시 이름
 */
export function resolutionLabel(code: string | null) {
  if (!code) return '미처리';

  return (resolutions as Record<string, string>)[code] ?? code;
}

/**
 * 목록과 상세가 같은 문구를 쓰도록 스토리 상태 표시 이름을 한 곳에서 정한다.
 * @param story 신고 대상 스토리
 * @returns 공개, 비공개, 공개 중단, 삭제 중 하나
 */
export function reportStoryState(story: ReportStory) {
  if (story.deletedAt) return '삭제';

  if (story.takenDownAt) return '공개 중단';

  return story.status === 'PUBLISHED' && story.visibility === 'PUBLIC'
    ? '공개'
    : '비공개';
}

/**
 * 스토리 상태에 따라 고를 수 있는 처리 결과를 정한다. 삭제된 스토리는 공개 중단을 서버가 409로 거절한다.
 * 이미 공개 중단된 스토리의 공개 중단은 다시 내리지 않고 신고만 닫는다.
 * @param story 신고 대상 스토리
 * @returns 화면에 보일 처리 결과 순서
 */
export function availableResolutions(story: ReportStory): Resolution[] {
  if (story.deletedAt) return ['STORY_DELETED', 'NO_VIOLATION'];

  return ['TAKEN_DOWN', 'NO_VIOLATION'];
}

export const elapsedLevels = { warning: 12 * 3600, danger: 24 * 3600 };

/**
 * 서버가 준 경과 초를 화면 문구와 강조 단계로 바꾼다.
 * @param seconds 가장 오래된 미처리 신고부터 응답 시각까지의 초
 * @returns 경과 문구와 강조 단계
 */
export function elapsed(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const text =
    hours >= 24
      ? `${Math.floor(hours / 24)}일 ${hours % 24}시간`
      : hours > 0
        ? `${hours}시간 ${minutes}분`
        : `${minutes}분`;
  const level =
    seconds >= elapsedLevels.danger
      ? 'danger'
      : seconds >= elapsedLevels.warning
        ? 'warning'
        : 'normal';

  return { text, level } as const;
}

export interface ResolveForm {
  resolution: Resolution | '';
  takedownReason: TakedownReason | '';
  takedownDetail: string;
  memo: string;
}

export const emptyResolveForm: ResolveForm = {
  resolution: '',
  takedownReason: '',
  takedownDetail: '',
  memo: '',
};

// 서버 OpenAPI의 처리 요청은 교차 조건과 상세 사유의 공백 거부를 싣지 않는다. 화면이 계약(MODERATION 4-2-18)대로 먼저 막는다.
// Kotlin String.length와 같은 UTF-16 코드 단위로 입력 길이를 센다.
function validText(value: string, max: number) {
  const length = value.trim().length;

  return length > 0 && length <= max;
}

/**
 * 처리 대화상자 입력에서 처음 막히는 항목을 찾는다.
 * @param form 처리 대화상자 입력
 * @returns 막힌 항목 이름, 보낼 수 있으면 null
 */
export function resolveFormProblem(form: ResolveForm) {
  if (!form.resolution) return 'resolution';

  if (form.resolution === 'TAKEN_DOWN') {
    if (!form.takedownReason) return 'takedownReason';

    if (
      form.takedownReason === 'ETC' &&
      !validText(form.takedownDetail, resolveReportsBodyTakedownReasonDetailMax)
    )
      return 'takedownDetail';
  }

  if (!validText(form.memo, resolveReportsBodyReasonMax)) return 'memo';

  return null;
}

/**
 * 처리 요청 본문을 만든다. reportedUntil은 서버가 준 마이크로초 문자열을 그대로 싣는다.
 * 공개 중단이 아니면 사유 분류를, 기타가 아니면 입력 사유를 싣지 않는다(실으면 서버가 400으로 거절한다).
 * @param form 처리 대화상자 입력
 * @param reportedUntil 상세 응답의 latestOpenReportedAt 원문
 * @returns 처리 요청 본문
 */
export function resolveBody(form: ResolveForm, reportedUntil: string) {
  return {
    resolution: form.resolution,
    reportedUntil,
    ...(form.resolution === 'TAKEN_DOWN'
      ? { takedownReasonCode: form.takedownReason }
      : {}),
    ...(form.resolution === 'TAKEN_DOWN' && form.takedownReason === 'ETC'
      ? { takedownReasonDetail: form.takedownDetail.trim() }
      : {}),
    reason: form.memo.trim(),
  };
}

const conflictMessages: Record<string, string> = {
  STORY_NOT_TAKEDOWNABLE:
    '공개 중단할 수 없는 스토리입니다. 상세를 새로 불러왔습니다.',
  STORY_NOT_DELETED: '삭제되지 않은 스토리입니다. 상세를 새로 불러왔습니다.',
};

/**
 * 처리 실패의 상태와 오류 코드를 화면 문구로 바꾼다. 응답 본문의 다른 값은 쓰지 않는다.
 * @param status HTTP 상태
 * @param data 오류 응답 본문
 * @returns 대화상자에 보일 오류 문구
 */
export function resolveErrorMessage(status: number, data: unknown) {
  const code =
    typeof data === 'object' && data !== null && 'code' in data
      ? String(data.code)
      : '';

  if (status === 409)
    return (
      conflictMessages[code] ??
      '처리할 수 없는 상태의 스토리입니다. 상세를 새로 불러왔습니다.'
    );

  if (status === 404)
    return '스토리를 찾을 수 없습니다. 목록에서 다시 확인해 주세요.';

  if (status === 403) return '신고를 처리할 권한이 없습니다.';

  if (status === 400) return '입력값을 확인해 주세요.';

  return '신고를 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.';
}

/**
 * 처리 응답을 성공 알림 문구로 바꾼다. 닫은 신고가 없어도 실패로 보이지 않는다.
 * @param result 처리 응답의 종결 수와 남은 미처리 수
 * @returns 성공 알림 문구
 */
export function resolvedMessage(result: {
  resolvedCount: number;
  remainingOpenCount: number;
}) {
  const head =
    result.resolvedCount === 0
      ? '이미 처리된 신고입니다.'
      : `신고 ${result.resolvedCount}건을 처리했습니다.`;

  return result.remainingOpenCount > 0
    ? `${head} 처리 뒤 새로 들어온 신고 ${result.remainingOpenCount}건이 남아 있습니다.`
    : head;
}
