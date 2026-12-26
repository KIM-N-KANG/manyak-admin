// @vitest-environment jsdom

import { createElement } from 'react';

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AdminShell } from '@/components/admin/admin-shell';

const navigation = vi.hoisted(() => ({ pathname: '/dashboard', search: '' }));

vi.mock('next/navigation', () => ({
  usePathname: () => navigation.pathname,
  useSearchParams: () => new URLSearchParams(navigation.search),
}));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  navigation.search = '';
});
beforeEach(() => {
  const values = new Map<string, string>();

  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    clear: () => values.clear(),
  });
});

const entries = [
  ['/dashboard', '개요'],
  ['/analytics/inflow', '유입'],
  ['/analytics/audience', '사용자'],
  ['/analytics/content', '콘텐츠'],
  ['/analytics/chats', '채팅'],
  ['/analytics/revenue', '수익'],
  ['/members', '회원'],
  ['/stories', '스토리'],
  ['/moderation/submissions', '검수 제출'],
  ['/moderation/reports', '신고 처리'],
  ['/originals', '오리지널'],
  ['/home-sections', '홈 섹션'],
  ['/chats', '채팅'],
  ['/payments', '결제'],
  ['/credits/transactions', '이프'],
  ['/notices', '공지'],
  ['/audit-logs', '감사 로그'],
  ['/notifications/campaigns', '캠페인'],
  ['/notifications/stats', '발송 통계'],
  ['/notifications/templates', '문구 템플릿'],
  ['/analytics/ops', '지표'],
] as const;

function shell(pathname: string) {
  navigation.pathname = pathname;

  return render(
    createElement(AdminShell, null, createElement('h1', null, '본문')),
  );
}

describe('관리자 메뉴 구조', () => {
  it('번호 없는 네 구역에 지정한 메뉴를 순서대로 배치한다', () => {
    shell('/dashboard');

    fireEvent.click(screen.getByRole('button', { name: '관리' }));
    fireEvent.click(screen.getByRole('button', { name: '알림' }));
    fireEvent.click(screen.getByRole('button', { name: '운영' }));

    const nav = screen.getByRole('navigation', { name: '관리자 메뉴' });

    expect(
      within(nav)
        .getAllByRole('heading', { level: 2 })
        .map((heading) => heading.textContent?.replace('▸', '')),
    ).toEqual(['대시보드', '관리', '알림', '운영']);
    expect(
      within(nav)
        .getAllByRole('link')
        .map((link) => [link.getAttribute('href'), link.textContent]),
    ).toEqual(entries);
    expect(
      within(nav)
        .getByRole('region', { name: '대시보드' })
        .querySelectorAll('a'),
    ).toHaveLength(6);
    expect(
      within(nav).getByRole('region', { name: '관리' }).querySelectorAll('a'),
    ).toHaveLength(11);
    expect(
      within(nav).getByRole('region', { name: '알림' }).querySelectorAll('a'),
    ).toHaveLength(3);
    expect(
      screen
        .getAllByRole('link', { name: '마냑 관리자' })
        .map((link) => link.getAttribute('href')),
    ).toEqual(['/dashboard', '/dashboard']);
  });

  it.each(entries)('%s는 %s 메뉴만 활성화한다', (pathname, label) => {
    shell(pathname);

    const active = screen
      .getAllByRole('link')
      .filter((link) => link.getAttribute('aria-current') === 'page');

    expect(active).toHaveLength(1);
    expect(active[0].textContent).toBe(label);
  });

  it.each(
    entries.filter(([path]) =>
      ['/members', '/stories', '/chats', '/payments'].includes(path),
    ),
  )('%s 상세도 %s 메뉴를 활성화한다', (pathname, label) => {
    shell(`${pathname}/00000001-0000-4000-8000-000000000001`);

    const active = screen
      .getAllByRole('link')
      .filter((link) => link.getAttribute('aria-current') === 'page');

    expect(active).toHaveLength(1);
    expect(active[0].textContent).toBe(label);
  });

  it('지표 메뉴는 플랫폼, 대상, 캠페인을 유지하고 기간과 다른 조건은 붙이지 않는다', () => {
    navigation.search =
      'tab=activity&platform=android&segment=member&campaign=TEST&range=last7d&storyId=x';
    shell('/analytics/audience');

    fireEvent.click(screen.getByRole('button', { name: '운영' }));

    const group = screen.getByRole('navigation', { name: '관리자 메뉴' });

    for (const [path] of entries.filter(([path]) =>
      path.startsWith('/analytics/'),
    )) {
      expect(
        group.querySelector(
          `a[href="${path}?platform=android&segment=member&campaign=TEST"]`,
        ),
      ).toBeTruthy();
    }

    expect(
      within(group).getByRole('link', { name: '개요' }).getAttribute('href'),
    ).toBe('/dashboard');
    fireEvent.click(screen.getByRole('button', { name: '관리' }));
    expect(
      screen
        .getByRole('region', { name: '관리' })
        .querySelector('a[href="/members"]'),
    ).toBeTruthy();
  });

  it('비슷한 접두사 경로를 활성 메뉴로 오인하지 않는다', () => {
    shell('/dashboard/analytics-other');
    expect(
      screen
        .getAllByRole('link')
        .some((link) => link.hasAttribute('aria-current')),
    ).toBe(false);
  });
});

it('다른 구역을 접고 펼친 상태는 새로고침 뒤 유지하고 현재 구역은 접히지 않는다', () => {
  const view = shell('/members');
  const current = screen.getByRole('button', { name: '관리' });

  expect(current.getAttribute('aria-expanded')).toBe('true');
  fireEvent.click(current);
  expect(current.getAttribute('aria-expanded')).toBe('true');

  const other = screen.getByRole('button', { name: '알림' });

  expect(other.getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(other);
  expect(other.getAttribute('aria-expanded')).toBe('true');
  view.unmount();
  shell('/members');
  expect(
    screen.getByRole('button', { name: '알림' }).getAttribute('aria-expanded'),
  ).toBe('true');
  fireEvent.click(screen.getByRole('button', { name: '알림' }));
  expect(screen.queryByRole('link', { name: '캠페인' })).toBeNull();
});

it('사이드바 하단에 로그인 관리자 닉네임과 로그아웃을 표시한다', () => {
  render(createElement(AdminShell, { nickname: '운영자 이름' }, '내용'));
  expect(screen.getByText('운영자 이름')).toBeTruthy();
  expect(screen.getByRole('button', { name: '로그아웃' })).toBeTruthy();
});

it('미리보기 닉네임과 고정 데이터 표시를 노출하고 로그아웃을 숨긴다', () => {
  render(
    createElement(AdminShell, { nickname: '미리보기', preview: true }, '본문'),
  );
  expect(screen.getByText('미리보기')).toBeTruthy();
  expect(screen.getByText('고정 데이터 미리보기')).toBeTruthy();
  expect(screen.queryByRole('button', { name: '로그아웃' })).toBeNull();
});

it('사이드바 하단에 빌드 시점 버전 표시를 노출한다', () => {
  vi.stubEnv('APP_VERSION_LABEL', 'v0.7.0 · abc1234');
  render(createElement(AdminShell, { nickname: '운영자 이름' }, '내용'));
  expect(screen.getByText('v0.7.0 · abc1234')).toBeTruthy();
  vi.unstubAllEnvs();
});

describe('모바일 메뉴 서랍', () => {
  function open() {
    const trigger = screen.getByRole('button', { name: '관리자 메뉴' });

    fireEvent.click(trigger);

    return {
      trigger,
      drawer: screen.getByRole('dialog', { name: '관리자 메뉴' }),
    };
  }

  it('햄버거 버튼으로 서랍을 열고 aria 관계와 포커스를 서랍 안으로 옮긴다', async () => {
    vi.stubEnv('APP_VERSION_LABEL', 'v0.19.1 · abc1234');
    navigation.pathname = '/dashboard';
    render(createElement(AdminShell, { nickname: '운영자 이름' }, '본문'));

    const trigger = screen.getByRole('button', { name: '관리자 메뉴' });

    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('dialog')).toBeNull();

    const { drawer } = open();

    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(trigger.getAttribute('aria-controls')).toBe(drawer.id);
    expect(
      within(drawer).getByRole('navigation', { name: '관리자 메뉴' }),
    ).toBeTruthy();
    expect(within(drawer).getByRole('link', { name: '개요' })).toBeTruthy();
    expect(
      within(drawer).getByRole('button', { name: '외부 도구' }),
    ).toBeTruthy();
    expect(within(drawer).getByText('운영자 이름')).toBeTruthy();
    expect(within(drawer).getByText('v0.19.1 · abc1234')).toBeTruthy();
    await waitFor(() =>
      expect(drawer.contains(document.activeElement)).toBe(true),
    );
    vi.unstubAllEnvs();
  });

  it('메뉴 항목으로 이동하면 서랍을 닫는다', () => {
    shell('/dashboard');

    const { trigger, drawer } = open();
    const link = within(drawer).getByRole('link', { name: '유입' });

    link.addEventListener('click', (event) => event.preventDefault());
    fireEvent.click(link);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('Esc로 닫으면 포커스를 햄버거 버튼으로 돌려준다', async () => {
    shell('/dashboard');

    const { trigger, drawer } = open();

    fireEvent.keyDown(drawer, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it('서랍을 연 채 경로가 바뀌면 닫히고 이전 경로로 돌아와도 다시 열리지 않는다', () => {
    const view = shell('/dashboard');
    const { trigger } = open();
    const rerender = (pathname: string) => {
      navigation.pathname = pathname;
      view.rerender(
        createElement(AdminShell, null, createElement('h1', null, '본문')),
      );
    };

    rerender('/members');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    rerender('/dashboard');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('서랍을 연 채 데스크톱 너비가 됐다가 모바일로 돌아와도 다시 열리지 않는다', () => {
    const listeners = new Set<() => void>();
    const media = {
      matches: false,
      addEventListener: (_: string, listener: () => void) =>
        listeners.add(listener),
      removeEventListener: (_: string, listener: () => void) =>
        listeners.delete(listener),
    };
    const resize = (desktop: boolean) =>
      act(() => {
        media.matches = desktop;
        listeners.forEach((listener) => listener());
      });

    vi.stubGlobal('matchMedia', () => media);
    shell('/dashboard');

    const { trigger } = open();

    resize(true);
    expect(screen.queryByRole('dialog')).toBeNull();
    resize(false);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('버튼을 다시 누르면 닫는다', () => {
    shell('/dashboard');

    const { trigger } = open();

    fireEvent.click(trigger);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });
});
