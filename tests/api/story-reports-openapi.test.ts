import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

import { applyStoryReportsDraft } from '../../scripts/overlay-story-reports-openapi.mjs';
import transformAdminOpenapi from '../../scripts/transform-admin-openapi.mjs';

const snapshot = JSON.parse(readFileSync('docs/openapi/admin.json', 'utf8'));
const fragment = JSON.parse(
  readFileSync('scripts/story-reports-openapi-pr648.json', 'utf8'),
);

it('스냅샷에 신고 처리 경로가 없으면 서버 PR #648 조각의 세 경로를 생성 입력에만 더한다', () => {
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

it('서버 배포 뒤 스냅샷에 같은 경로가 들어와도 생성 입력은 조각을 쓸 때와 같다', () => {
  const extracted = structuredClone(snapshot);

  Object.assign(extracted.paths, structuredClone(fragment.paths));
  Object.assign(
    extracted.components.schemas,
    structuredClone(fragment.components.schemas),
  );

  const before = transformAdminOpenapi(snapshot);
  const after = transformAdminOpenapi(extracted);

  for (const path of Object.keys(fragment.paths))
    expect(after.paths[path]).toEqual(before.paths[path]);

  for (const name of Object.keys(fragment.components.schemas))
    expect(after.components.schemas[name]).toEqual(
      before.components.schemas[name],
    );

  expect(
    before.paths['/api/v1/admin/moderation/reports'].get.responses[200].content,
  ).toHaveProperty('application/json');
});
