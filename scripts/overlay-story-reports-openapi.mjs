// 신고 처리 계약 초안(KNK-2503, MODERATION 4-2-16~18)의 경로다. 서버 OpenAPI에 이 경로가 생기면 초안 대신 실제 스키마를 쓴다.
const listPath = '/api/v1/admin/moderation/reports';
const detailPath = '/api/v1/admin/moderation/stories/{storyId}/reports';
const resolvePath =
  '/api/v1/admin/moderation/stories/{storyId}/reports/resolve';
// 접수 시각은 마이크로초까지 온다. 처리 요청은 받은 문자열을 그대로 보낸다.
const nonBlank = '(?sU).*\\S.*';
const reportReasons = ['SPAM', 'INAPPROPRIATE', 'ETC'];
const resolutions = ['TAKEN_DOWN', 'NO_VIOLATION', 'STORY_DELETED'];
const takedownReasons = [
  'SEXUAL_CONTENT',
  'COPYRIGHT_INFRINGEMENT',
  'HATE_SPEECH',
];
const time = { type: 'string', format: 'date-time' };
const nullableTime = { type: ['string', 'null'], format: 'date-time' };
const storyId = {
  name: 'storyId',
  in: 'path',
  required: true,
  schema: { type: 'string', format: 'uuid' },
};
const security = [{ bearerAuth: [] }];
const tags = ['admin-moderation-controller'];

function ok(name) {
  return {
    200: {
      description: 'OK',
      content: {
        'application/json': {
          schema: { $ref: `#/components/schemas/${name}` },
        },
      },
    },
  };
}

function strict(properties, required = Object.keys(properties)) {
  return { type: 'object', properties, required };
}

const schemas = {
  AdminStoryReportListRequest: {
    type: 'object',
    properties: {
      page: { type: 'integer', format: 'int32', minimum: 1 },
      size: { type: 'integer', format: 'int32', minimum: 1, maximum: 100 },
      sort: { type: 'string', enum: ['oldestReportedAt'] },
      order: { type: 'string', enum: ['asc', 'desc'] },
    },
  },
  AdminStoryReportStory: strict({
    storyId: { type: 'string', format: 'uuid' },
    title: { type: 'string' },
    status: { type: 'string', enum: ['DRAFT', 'PUBLISHED'] },
    visibility: { type: 'string', enum: ['PUBLIC', 'PRIVATE'] },
    takenDownAt: nullableTime,
    deletedAt: nullableTime,
  }),
  AdminStoryReportSummary: strict({
    story: { $ref: '#/components/schemas/AdminStoryReportStory' },
    openReportCount: { type: 'integer', format: 'int32' },
    reasonCounts: strict(
      Object.fromEntries(
        reportReasons.map((reason) => [
          reason,
          { type: 'integer', format: 'int32' },
        ]),
      ),
    ),
    oldestReportedAt: time,
    latestReportedAt: time,
    elapsedSeconds: { type: 'integer', format: 'int64' },
  }),
  AdminStoryReportPage: strict({
    items: {
      type: 'array',
      items: { $ref: '#/components/schemas/AdminStoryReportSummary' },
    },
    page: { type: 'integer', format: 'int32' },
    size: { type: 'integer', format: 'int32' },
    totalElements: { type: 'integer', format: 'int64' },
    totalPages: { type: 'integer', format: 'int32' },
  }),
  AdminStoryReport: strict({
    reason: { type: 'string', enum: reportReasons },
    detail: { type: ['string', 'null'] },
    reportedAt: time,
    resolution: { type: ['string', 'null'], enum: [...resolutions, null] },
    resolvedAt: nullableTime,
  }),
  AdminStoryReports: strict({
    storyId: { type: 'string', format: 'uuid' },
    story: { $ref: '#/components/schemas/AdminStoryReportStory' },
    reports: {
      type: 'array',
      items: { $ref: '#/components/schemas/AdminStoryReport' },
    },
    truncated: { type: 'boolean' },
    openReportCount: { type: 'integer', format: 'int32' },
    latestOpenReportedAt: nullableTime,
  }),
  AdminStoryReportResolveRequest: {
    type: 'object',
    oneOf: [
      strict(
        {
          resolution: { type: 'string', enum: ['TAKEN_DOWN'] },
          takedownReasonCode: { type: 'string', enum: takedownReasons },
          takedownReasonDetail: { type: 'null' },
        },
        ['resolution', 'takedownReasonCode'],
      ),
      strict({
        resolution: { type: 'string', enum: ['TAKEN_DOWN'] },
        takedownReasonCode: { type: 'string', enum: ['ETC'] },
        takedownReasonDetail: {
          type: 'string',
          minLength: 1,
          maxLength: 100,
          pattern: nonBlank,
        },
      }),
      strict(
        {
          resolution: {
            type: 'string',
            enum: ['NO_VIOLATION', 'STORY_DELETED'],
          },
          takedownReasonCode: { type: 'null' },
          takedownReasonDetail: { type: 'null' },
        },
        ['resolution'],
      ),
    ],
    properties: {
      resolution: { type: 'string', enum: resolutions },
      reportedUntil: {
        ...time,
        description: '관리자가 본 가장 최근 신고의 접수 시각',
      },
      takedownReasonCode: {
        type: ['string', 'null'],
        enum: [...takedownReasons, 'ETC', null],
      },
      takedownReasonDetail: {
        type: ['string', 'null'],
        minLength: 1,
        maxLength: 100,
        pattern: nonBlank,
      },
      reason: {
        type: 'string',
        minLength: 1,
        maxLength: 500,
        pattern: nonBlank,
      },
    },
    required: ['resolution', 'reportedUntil', 'reason'],
  },
  AdminStoryReportResolved: strict({
    storyId: { type: 'string', format: 'uuid' },
    resolution: { type: 'string', enum: resolutions },
    resolvedCount: { type: 'integer', format: 'int32' },
    resolvedAt: time,
    takenDown: { type: 'boolean' },
    remainingOpenCount: { type: 'integer', format: 'int32' },
  }),
};

const paths = {
  [listPath]: {
    get: {
      tags,
      operationId: 'storyReports',
      parameters: [
        {
          name: 'query',
          in: 'query',
          required: true,
          schema: { $ref: '#/components/schemas/AdminStoryReportListRequest' },
        },
      ],
      responses: ok('AdminStoryReportPage'),
      security,
    },
  },
  [detailPath]: {
    get: {
      tags,
      operationId: 'storyReportDetail',
      parameters: [storyId],
      responses: ok('AdminStoryReports'),
      security,
    },
  },
  [resolvePath]: {
    post: {
      tags,
      operationId: 'resolveStoryReports',
      parameters: [storyId],
      requestBody: {
        content: {
          'application/json': {
            schema: {
              $ref: '#/components/schemas/AdminStoryReportResolveRequest',
            },
          },
        },
        required: true,
      },
      responses: ok('AdminStoryReportResolved'),
      security,
    },
  },
};

/** 실제 스냅샷은 보존하고 서버 OpenAPI에 아직 없는 신고 처리 초안 경로와 DTO만 생성 입력에 더한다. */
export function applyStoryReportsDraft(document) {
  if (Object.keys(paths).some((path) => document.paths?.[path]))
    return document;

  document.paths = { ...document.paths, ...structuredClone(paths) };
  document.components.schemas = {
    ...document.components.schemas,
    ...structuredClone(schemas),
  };

  return document;
}
