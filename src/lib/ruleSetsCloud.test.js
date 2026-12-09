import { describe, expect, it } from 'vitest';
import {
  openFreshDefaultWorkspace,
  resolveCloudActiveSetId,
  resolveHydratedActiveSetId,
} from './ruleSetsCloud.js';

describe('resolveCloudActiveSetId', () => {
  const sets = [{ id: 'a' }, { id: 'b' }];

  it('저장된 activeSetId가 목록에 있으면 그대로', () => {
    expect(resolveCloudActiveSetId('b', sets)).toBe('b');
  });

  it('없거나 비어 있으면 첫 세트', () => {
    expect(resolveCloudActiveSetId('missing', sets)).toBe('a');
    expect(resolveCloudActiveSetId(null, sets)).toBe('a');
  });

  it('목록이 비어 있으면 null', () => {
    expect(resolveCloudActiveSetId('a', [])).toBeNull();
  });
});

describe('resolveHydratedActiveSetId', () => {
  const sets = [
    { id: 'draft', name: '', savedAt: undefined },
    {
      id: 'saved',
      name: '내 프로젝트',
      savedAt: '2025-06-01T12:00:00.000Z',
    },
  ];

  it('localStorage 활성이 저장 프로젝트면 클라우드 초안보다 우선', () => {
    expect(resolveHydratedActiveSetId(sets, 'saved', 'draft')).toBe('saved');
  });

  it('로컬 초안이면 저장 프로젝트를 자동으로 열지 않는다', () => {
    expect(resolveHydratedActiveSetId(sets, 'draft', 'draft')).toBe('draft');
  });

  it('활성 id가 없으면 이름 없는 초안을 고른다', () => {
    expect(resolveHydratedActiveSetId(sets, null, null)).toBe('draft');
  });

  it('활성 id가 저장 프로젝트면 savedAt과 관계없이 그대로', () => {
    const many = [
      { id: 'old', name: '1111', savedAt: '2026-06-22T00:00:00.000Z' },
      { id: 'new', name: '2222', savedAt: '2026-06-24T00:00:00.000Z' },
    ];
    expect(resolveHydratedActiveSetId(many, 'old', null)).toBe('old');
    expect(resolveHydratedActiveSetId(many, 'new', null)).toBe('new');
  });
});

describe('openFreshDefaultWorkspace', () => {
  function makeDefault() {
    return {
      id: 'fresh',
      name: '',
      builtInEnabled: { a: true },
      cautionEnabled: { b: true },
    };
  }

  it('이름 없는 초안을 기본 설정으로 덮고 그걸 연다', () => {
    const sets = [
      {
        id: 'draft',
        name: '',
        builtInEnabled: { a: false },
        cautionEnabled: { b: false },
      },
      {
        id: 'saved',
        name: '샘플',
        savedAt: '2025-06-01T12:00:00.000Z',
        builtInEnabled: { a: false },
      },
    ];
    const opened = openFreshDefaultWorkspace(sets, makeDefault);
    expect(opened.activeId).toBe('draft');
    expect(opened.sets).toHaveLength(2);
    expect(opened.sets.find((s) => s.id === 'saved')?.name).toBe('샘플');
    expect(opened.sets.find((s) => s.id === 'draft')).toMatchObject({
      id: 'draft',
      name: '',
      builtInEnabled: { a: true },
      cautionEnabled: { b: true },
    });
  });

  it('초안이 없으면 기본 설정 초안을 추가한다', () => {
    const sets = [
      {
        id: 'saved',
        name: '샘플',
        savedAt: '2025-06-01T12:00:00.000Z',
      },
    ];
    const opened = openFreshDefaultWorkspace(sets, makeDefault);
    expect(opened.activeId).toBe('fresh');
    expect(opened.sets).toHaveLength(2);
    expect(opened.sets.map((s) => s.id)).toEqual(['saved', 'fresh']);
  });
});
