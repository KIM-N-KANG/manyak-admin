import { readFileSync } from 'node:fs';

// 신고 처리 경로(KNK-2503, MODERATION 4-2-16~18)의 서버 OpenAPI 조각이다.
// manyak-server PR #648 커밋 ae637683e7d12a8abb3d2ea3a2c7d5894aeb99c4의 /v3/api-docs에서 세 경로와 참조 스키마만 그대로 잘라 왔다.
// 서버 배포 뒤 api:extract로 스냅샷에 같은 경로가 들어오면 이 조각은 쓰이지 않는다.
const fragment = JSON.parse(
  readFileSync(
    new URL('./story-reports-openapi-pr648.json', import.meta.url),
    'utf8',
  ),
);

/** 실제 스냅샷은 보존하고 서버 OpenAPI에 아직 없는 신고 처리 경로와 DTO만 생성 입력에 더한다. */
export function applyStoryReportsDraft(document) {
  if (Object.keys(fragment.paths).some((path) => document.paths?.[path]))
    return document;

  document.paths = { ...document.paths, ...structuredClone(fragment.paths) };
  document.components.schemas = {
    ...document.components.schemas,
    ...structuredClone(fragment.components.schemas),
  };

  return document;
}
