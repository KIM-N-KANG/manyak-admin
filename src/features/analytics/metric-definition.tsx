'use client';

import { createContext, type ReactNode, useContext } from 'react';

import { HelpTooltip } from '@/components/admin/help-tooltip';

import {
  activityHoursDefinitionStart,
  metricDefinitions,
  overviewAiCostDefinition,
  overviewSignupDefinition,
} from './metric-definitions-data';

export const MetricScope = createContext('');

export const definitionTitles: Record<string, Record<string, number>> = {
  overview: {
    '오늘 활성 사용자': 76,
    가입자: overviewSignupDefinition,
    '스토리 생성': 77,
    'AI 비용': overviewAiCostDefinition,
    '채팅 시작': 77,
    턴: 77,
    '결제 금액 (환불 포함)': 77,
    '앱 설치(Android)': 78,
  },
  ...Object.fromEntries(
    ['messages', 'signups', 'stories', 'payments'].map((metric, i) => [
      `hours-${metric}`,
      Object.fromEntries(
        [
          '기간 합계',
          '하루 평균',
          '가장 많은 시간대',
          '요일 시간 격자',
          '전체 수치 표',
        ].map((title) => [title, activityHoursDefinitionStart + i]),
      ),
    ]),
  ),
  'payment-metrics': {
    '결제 전환율': 81,
    '결제 회원 1인당 금액': 82,
    '첫 결제': 83,
    '첫 결제까지 걸린 일수': 83,
    '상품별 매출': 84,
    환불률: 85,
  },
  margin: { '결제 금액': 77, 'AI 비용': 48, 마진: 86, 마진율: 86 },
  'credit-metrics': {
    '소모 비율': 87,
    '사유별 적립': 88,
    '사유별 소모': 88,
    '유효 잔액': 89,
    '잔액 분포': 89,
    '잔액 구성': 89,
  },
  consumption: {
    '공개 스토리': 90,
    '플레이된 스토리': 91,
    '플레이된 스토리 비율': 91,
    '상위 10편 집중도': 92,
    '플레이 순위': 93,
    창작자: 94,
    '창작자 비율': 94,
    '창작자 유지율': 95,
  },
  moderation: {
    판정: 96,
    거절률: 96,
    '일별 판정': 96,
    '실행 실패': 97,
    보류: 98,
    대기: 98,
    '처음 제출': 99,
    '거절 사유': 100,
  },
  depth: {
    '활성 회원': 101,
    '30일 활성 회원': 101,
    '활성 회원 1인당 턴': 102,
    '이어 가기 비율': 103,
    '재생성 비율': 104,
    고착도: 105,
  },
  acquisition: {
    '채팅 전환': 79,
    전환율: 80,
    '기기 유형별 웹 신규 방문자': 52,
    '첫 방문 활성화 퍼널': 53,
    '채팅 메시지 전송 사용자': 54,
    '5턴 이상 채팅 사용자': 54,
    '누적 도달': 54,
    '소재별 웹 신규 가입자': 55,
    '소재별 가입 합계': 55,
    '소재별 5턴 이상 채팅 사용자': 56,
    '앱 배너 사용자': 57,
    '배너 클릭률': 58,
    '배너 경유 앱 신규 사용자': 59,
    '설치 경로별 앱 신규 사용자': 60,
    '웹 DAU 평균': 0,
    '웹 DAU': 0,
    '신규 방문자': 1,
    '광고 유입 비중': 2,
    '유입 소스별 신규 방문자': 3,
    '웹 신규 가입자': 4,
    '누적 웹 신규 가입자': 4,
    '앱 신규 가입자': 5,
    '스토리라인 생성 요청': 6,
    '간편 제작 요청': 6,
    '제작 요청': 6,
    '채팅 메시지 전송': 6,
    '간편 제작 퍼널': 7,
    '상세 진입 퍼널': 8,
    '첫 유입 소스별 신규 방문자': 9,
    '커뮤니티와 SNS 게시글별 방문자': 10,
    '도달 회원': 11,
    '푸시 열람': 12,
    '알림함 열람': 75,
    열람률: 13,
    'Android 누적 기기 설치 수': 14,
    '누적 기기 설치 수와 활성 기기 수': 14,
    '활성 기기 수': 15,
    '일별 기기 설치 수와 앱 삭제 수': 16,
    '일별 기기 설치 수': 16,
    '일별 앱 삭제 수': 16,
  },
  users: {
    '활성 사용자 플랫폼 구성': 62,
    '사용자당 세션 수': 66,
    '일별 세션 수': 67,
    '가입 전환율': 68,
    '앱 신규 사용자': 69,
    '앱 신규 활성 사용자': 69,
    '활성화 비율': 69,
    MAU: 17,
    '마지막 날 DAU': 18,
    '일별 활성 사용자 (DAU)': 18,
    '신규 방문자': 19,
    '누적 신규 방문자': 19,
    '사용자당 채팅 메시지 전송 수': 20,
    '코호트 표': 21,
    '평균 세션 길이': 22,
    '세션 수': 23,
    '중앙값 구간': 23,
    '세션 길이 분포': 23,
    '신규 가입자': 24,
    '가입 경로': 25,
    '게스트 이관 회원': 26,
    '누적 가입자': 27,
    '가입 이벤트 기준 신규 가입자': 28,
  },
  conversion: {
    '신규 사용자 활성화': 70,
    '로그인 화면 가입': 71,
    '앱 신규 활성화': 72,
    '웹 이용 후 앱 이용': 61,
    '간편 제작 진입 채팅': 73,
    '웹 첫 접속': 29,
    '앱 첫 접속': 30,
    '간편 제작': 31,
    '상세 진입 채팅': 32,
    '게스트 한도 로그인': 33,
    '채팅 수': 34,
    '전체 채팅 수': 34,
    '게스트 채팅 수': 34,
    '회원 채팅 수': 34,
    'N턴 이상 도달률': 35,
    '게스트에서 회원으로': 36,
    '1턴 대비 도달률': 37,
    '1턴 대비 수치 표': 37,
  },
  quality: {
    '페르소나 시작 사용자 비율': 46,
    '주인공 종류별 채팅 시작 사용자': 74,
    활동량: 63,
    'AI 응답 저장': 63,
    '간편 제작 완료': 63,
    '일반 제작 제출': 63,
    '핵심 활동 사용자': 64,
    '핵심 활동 사용자 1인당 활동': 65,
    '채팅 메시지 전송': 38,
    '입력 방식별 채팅 메시지 전송': 38,
    '스트림 오류 표시': 39,
    '스트림 오류율': 39,
    '오류 표시 사용자': 40,
    '이프와 초대 신호 사용자': 41,
    '간편 제작 실패율': 42,
    '채팅 수': 43,
    '페르소나 사용 채팅 수': 43,
    '모델별 채팅 수': 44,
    '모델별 비중': 44,
    '채팅 비중': 44,
    '턴 수': 45,
    '모델별 턴 수': 45,
    '턴 비중': 45,
    '응답 저장 기준 모델별 턴 수': 47,
    '총 AI 비용': 48,
    '기능별 일별 비용': 48,
    비용: 48,
    '비용 표': 48,
    '턴당 원가': 49,
    '스토리당 원가': 50,
    '호출 수': 51,
    '입력 토큰': 51,
    '출력 토큰': 51,
    '토큰 수가 없는 호출 수': 51,
  },
};

export function definitionIndex(scope: string, title: string) {
  if (/^D\d+( 가중 평균)?$/.test(title)) return 21;

  const titles = definitionTitles[scope];

  return titles?.[title] ?? titles?.[title.replace(/ \([^)]*\)$/, '')];
}

export const noEventsHelp =
  '선택한 기간과 조건에서 이 지표의 기준 이벤트를 한 건도 받지 못했습니다. 그 행동이 없었거나 이벤트를 더 이상 보내지 않는 경우입니다.';

export function DefinitionText({ index }: { index: number }) {
  const row = metricDefinitions[index];

  return (
    <div className="space-y-2">
      {['출처', '대상', '계산', '날짜'].map((label, i) => (
        <p key={label}>
          <strong>{label}</strong>{' '}
          {row[i + 2].split('<br>').map((line, j) => (
            <span key={j}>
              {j ? <br /> : null}
              {line}
            </span>
          ))}
        </p>
      ))}
    </div>
  );
}

export type MetricDefinitionTitle = string | readonly string[];

export function MetricHelp({
  title,
  definitionTitle = title,
  children,
  noEvents = false,
}: {
  title: string;
  definitionTitle?: MetricDefinitionTitle | null;
  children?: ReactNode;
  noEvents?: boolean;
}) {
  const scope = useContext(MetricScope);
  const titles =
    typeof definitionTitle === 'string'
      ? [definitionTitle]
      : (definitionTitle ?? []);
  const definitions = [
    ...new Map(
      titles.flatMap((name) => {
        const index = definitionIndex(scope, name);

        return index === undefined ? [] : [[index, name] as const];
      }),
    ).entries(),
  ];

  if (!definitions.length && !children && !noEvents) return null;

  return (
    <HelpTooltip label={`${title} 지표 정의`}>
      {definitions.map(([index, name]) => (
        <div key={index} className="space-y-2 not-first:mt-4">
          {definitions.length > 1 ? (
            <p className="font-semibold">{name}</p>
          ) : null}
          <DefinitionText index={index} />
        </div>
      ))}
      {children ? <div className="mt-2">{children}</div> : null}
      {noEvents ? <p className="mt-2">{noEventsHelp}</p> : null}
    </HelpTooltip>
  );
}

/** 이미 별도 상태가 있는 값과 비율, 평균, DB 값을 수신 없음 판정에서 뺀다. */
export function eventMetric(scope: string, title: string) {
  const index = definitionIndex(scope, title);

  return (
    (index !== undefined &&
      [0, 1, 3, 4, 5, 6, 18, 19, 28, 38, 40, 41].includes(index)) ||
    (scope === 'quality' && title === '스트림 오류 표시')
  );
}

export function allZero(values: (number | null | undefined)[]) {
  return values.length > 0 && values.every((value) => value === 0);
}
