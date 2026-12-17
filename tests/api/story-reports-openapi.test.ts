import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

import { applyStoryReportsDraft } from '../../scripts/overlay-story-reports-openapi.mjs';

const snapshot = JSON.parse(readFileSync('docs/openapi/admin.json', 'utf8'));

it('스냅샷에 신고 처리 경로가 없으면 KNK-2503 초안 세 경로를 생성 입력에만 더한다', () => {
  const document = applyStoryReportsDraft(structuredClone(snapshot));

  expect(Object.keys(document.paths)).toEqual(
    expect.arrayContaining([
      '/api/v1/admin/moderation/reports',
      '/api/v1/admin/moderation/stories/{storyId}/reports',
      '/api/v1/admin/moderation/stories/{storyId}/reports/resolve',
    ]),
  );
  expect(snapshot.paths['/api/v1/admin/moderation/reports']).toBeUndefined();
});

it('서버 OpenAPI가 신고 처리 경로를 주면 초안을 덮어쓰지 않는다', () => {
  const real = structuredClone(snapshot);

  real.paths['/api/v1/admin/moderation/reports'] = { get: { marker: true } };

  const document = applyStoryReportsDraft(real);

  expect(document.paths['/api/v1/admin/moderation/reports']).toEqual({
    get: { marker: true },
  });
  expect(
    document.paths['/api/v1/admin/moderation/stories/{storyId}/reports'],
  ).toBeUndefined();
});
