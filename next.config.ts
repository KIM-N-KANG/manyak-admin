import { type NextConfig } from 'next';

import { version } from './package.json';

const commit = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7);

const nextConfig: NextConfig = {
  reactCompiler: true,
  // 저장소 AGENTS.md는 직접 관리하므로 next dev가 안내 블록을 덧붙이지 않게 한다.
  agentRules: false,
  // 사이드바 버전 표시용 공개 값이다. 빌드 시점에 클라이언트 번들에 들어간다.
  env: {
    APP_VERSION_LABEL: [`v${version}`, commit].filter(Boolean).join(' · '),
  },
};

export default nextConfig;
