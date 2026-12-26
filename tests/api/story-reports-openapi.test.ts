import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

import transformAdminOpenapi from '../../scripts/transform-admin-openapi.mjs';

const snapshot = JSON.parse(readFileSync('docs/openapi/admin.json', 'utf8'));
const generatedInput = transformAdminOpenapi(snapshot);

it.each([
  ['reports', 'get', 'AdminReportPage'],
  ['stories/{storyId}/reports', 'get', 'AdminStoryReports'],
  ['stories/{storyId}/reports/resolve', 'post', 'StoryReportResolveResponse'],
])(
  '신고 %s의 실제 응답 참조를 JSON 생성 입력에 유지한다',
  (suffix, method, name) => {
    const path = `/api/v1/admin/moderation/${suffix}`;
    const response = snapshot.paths[path][method].responses[200].content['*/*'];

    expect(response.schema.$ref).toBe(`#/components/schemas/${name}`);
    expect(
      generatedInput.paths[path][method].responses[200].content[
        'application/json'
      ],
    ).toEqual(response);
  },
);
