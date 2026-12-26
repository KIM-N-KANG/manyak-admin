'use client';

import { useId, useRef, useState } from 'react';

import { useQueryClient } from '@tanstack/react-query';

import { customInstance, FetchError } from '@/api/mutator/custom-instance';
import { HelpTooltip } from '@/components/admin/help-tooltip';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/features/originals/confirm-dialog';
import {
  type TakedownReason,
  takedownReasons,
} from '@/features/stories/takedown';

import {
  availableResolutions,
  emptyResolveForm,
  reportResult,
  type Resolution,
  resolutions,
  resolveBody,
  resolvedMessage,
  resolveErrorMessage,
  type ResolveForm,
  resolveFormProblem,
  type StoryReportDetail,
} from './reports';

/**
 * 스토리 신고를 한 번에 처리하는 버튼과 확인 대화상자를 만든다.
 * 신고 설명과 입력값은 로그, 오류 보고, URL, 브라우저 저장소에 남기지 않는다.
 * @param props 상세 응답과 상세 조회 키
 * @returns 처리 버튼, 대화상자, 마지막 성공 알림
 */
export function useReportResolve({
  detail,
  detailUrl,
}: {
  detail: StoryReportDetail | undefined;
  detailUrl: string;
}) {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<ResolveForm>(emptyResolveForm);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState<{
    key: number;
    message: string;
  } | null>(null);
  // 같은 프레임의 두 번째 클릭은 상태 갱신 전이라 버튼 잠금만으로 막을 수 없어 ref로도 막는다.
  const inFlight = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const first = useRef<HTMLInputElement>(null);
  const id = useId();
  const problem = resolveFormProblem(form);
  const story = detail?.story;
  const reportedUntil = detail?.latestOpenReportedAt ?? null;
  const takenDown = Boolean(story?.takenDownAt) && !story?.deletedAt;

  function change(value: boolean) {
    if (value) setSuccess(null);

    setOpen(value);
    setForm(emptyResolveForm);
    setError('');
  }

  const invalidateList = () =>
    client.invalidateQueries({
      predicate: (query) =>
        typeof query.queryKey[0] === 'string' &&
        ['/api/moderation/reports', '/api/stories'].includes(
          query.queryKey[0].split('?')[0],
        ),
    });
  const refetchDetail = () =>
    client.invalidateQueries({ queryKey: [detailUrl], exact: true });

  async function confirm() {
    if (problem || !reportedUntil || inFlight.current || !story) return;

    inFlight.current = true;
    setPending(true);
    setError('');

    try {
      const response = await customInstance<{
        data: unknown;
      }>(
        `/api/moderation/stories/${encodeURIComponent(story.storyId)}/reports/resolve`,
        {
          method: 'POST',
          body: JSON.stringify(resolveBody(form, reportedUntil)),
        },
      );

      const result = reportResult.parse(response.data);

      if (
        result.storyId !== story.storyId ||
        result.resolution !== form.resolution
      )
        throw new Error('신고 처리 결과가 요청과 일치하지 않는다.');

      change(false);
      setSuccess((last) => ({
        key: (last?.key ?? 0) + 1,
        message: resolvedMessage(result),
      }));
      await Promise.all([invalidateList(), refetchDetail()]);
    } catch (failure) {
      const status = failure instanceof FetchError ? failure.status : 0;

      if (status === 409) await refetchDetail();

      if (status === 404) await invalidateList();

      setError(
        resolveErrorMessage(
          status,
          failure instanceof FetchError ? failure.data : null,
        ),
      );
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  function pick(resolution: Resolution) {
    setForm((current) => ({
      ...current,
      resolution,
      takedownReason: '',
      takedownDetail: '',
    }));
  }

  const trig = reportedUntil ? (
    <Button ref={trigger} onClick={() => change(true)}>
      신고 처리
    </Button>
  ) : (
    <Button disabled>미처리 신고 없음</Button>
  );

  const dialog = story ? (
    <ConfirmDialog
      open={open}
      onOpenChange={change}
      title="신고 처리"
      description={`이 스토리의 미처리 신고 ${detail?.openReportCount ?? 0}건을 한 번에 처리합니다. 이 화면을 연 뒤 들어온 신고는 처리하지 않고 남깁니다.`}
      pending={pending}
      onConfirm={confirm}
      error={error}
      canConfirm={!problem}
      confirmLabel="처리"
      confirmVariant={
        form.resolution === 'TAKEN_DOWN' && !takenDown
          ? 'destructive'
          : undefined
      }
      initialFocus={first}
      finalFocus={trigger}>
      <fieldset disabled={pending} className="mt-5 space-y-2 text-sm">
        <legend className="mb-2">처리 결과</legend>
        {availableResolutions(story).map((code, index) => (
          <label key={code} className="flex min-h-9 items-center gap-2">
            <input
              ref={index === 0 ? first : undefined}
              type="radio"
              name={`${id}-resolution`}
              value={code}
              checked={form.resolution === code}
              onChange={() => pick(code)}
            />
            {code === 'TAKEN_DOWN' && takenDown
              ? '공개 중단 (이미 적용됨)'
              : resolutions[code]}
          </label>
        ))}
      </fieldset>
      {form.resolution === 'TAKEN_DOWN' ? (
        <fieldset disabled={pending} className="mt-4 space-y-2 text-sm">
          <legend className="mb-2 flex items-center gap-2">
            공개 중단 사유
            {takenDown ? (
              <HelpTooltip label="공개 중단 사유 도움말">
                이미 공개 중단된 스토리라 다시 공개 중단하지 않고 신고만
                닫습니다.
              </HelpTooltip>
            ) : null}
          </legend>
          {Object.entries(takedownReasons).map(([code, label]) => (
            <label key={code} className="flex min-h-9 items-center gap-2">
              <input
                type="radio"
                name={`${id}-takedown`}
                value={code}
                checked={form.takedownReason === code}
                onChange={() =>
                  setForm((current) => ({
                    ...current,
                    takedownReason: code as TakedownReason,
                    takedownDetail: '',
                  }))
                }
              />
              {label}
            </label>
          ))}
        </fieldset>
      ) : null}
      {form.resolution === 'TAKEN_DOWN' && form.takedownReason === 'ETC' ? (
        <div className="mt-4 text-sm">
          <label htmlFor={`${id}-detail`} className="mb-2 block">
            소유자에게 보일 사유
          </label>
          <input
            id={`${id}-detail`}
            className="control w-full"
            value={form.takedownDetail}
            maxLength={100}
            disabled={pending}
            placeholder="예: 실존 인물 비방"
            aria-invalid={problem === 'takedownDetail'}
            aria-describedby={
              problem === 'takedownDetail' ? `${id}-detail-missing` : undefined
            }
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                takedownDetail: event.target.value.slice(0, 100),
              }))
            }
          />
          <p className="mt-1 text-right text-xs text-muted-foreground">
            {form.takedownDetail.length}/100
          </p>
          {problem === 'takedownDetail' ? (
            <p id={`${id}-detail-missing`} className="mt-2 text-destructive">
              소유자에게 보일 사유를 입력해 주세요.
            </p>
          ) : null}
        </div>
      ) : null}
      <div className="mt-4 text-sm">
        <div className="mb-2 flex items-center gap-2">
          <label htmlFor={`${id}-memo`}>처리 메모</label>
          <HelpTooltip label="처리 메모 도움말">
            감사 로그에만 남고 소유자와 신고자에게 보내지 않습니다.
          </HelpTooltip>
        </div>
        <textarea
          id={`${id}-memo`}
          className="control min-h-24 w-full"
          value={form.memo}
          disabled={pending}
          maxLength={500}
          aria-invalid={problem === 'memo' && form.memo.length > 0}
          onChange={(event) =>
            setForm((current) => ({
              ...current,
              memo: event.target.value.slice(0, 500),
            }))
          }
        />
        <p className="mt-1 text-right text-xs text-muted-foreground">
          {form.memo.length}/500
        </p>
        {problem === 'memo' && form.memo.length > 0 ? (
          <p className="mt-1 text-destructive">처리 메모를 입력해 주세요.</p>
        ) : null}
      </div>
    </ConfirmDialog>
  ) : null;

  return { trigger: trig, dialog, success };
}
