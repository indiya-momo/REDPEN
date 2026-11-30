import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  STDICT_MAIN_URL,
  stdictLinkFor,
  stdictSearchUrl,
  stdictViewUrl,
} from './stdictLinks.js';
import { STANDARD_KOREAN_DICT_URL } from './koreanNormsLinks.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const INDEX_PATH = path.resolve(__dirname, '../../public/data/stdict-link-index.json');

const fakeIndex = {
  가닿다: [1848],
  도중: [413053, 87940, 87941],
};

describe('주소 형식', () => {
  it('직결 화면 주소는 wordNo와 searchKeywordTo=3을 붙인다', () => {
    expect(stdictViewUrl(1848)).toBe(
      'https://kdict.korean.go.kr/standard/search/searchView.do?wordNo=1848&searchKeywordTo=3',
    );
  });

  it('검색 주소는 고칠 말을 UTF-8 퍼센트 인코딩한다', () => {
    expect(stdictSearchUrl('도중')).toBe(
      'https://kdict.korean.go.kr/standard/search/searchResult.do?pageSize=10&searchKeyword=%EB%8F%84%EC%A4%91',
    );
  });

  it('사전 첫 화면 주소는 새 주소다', () => {
    expect(STDICT_MAIN_URL).toBe('https://kdict.korean.go.kr/standard/main/main.do');
  });

  it('편집자 검토 필요 제목 링크도 같은 새 첫 화면 주소를 쓴다', () => {
    expect(STANDARD_KOREAN_DICT_URL).toBe(STDICT_MAIN_URL);
  });
});

describe('stdictLinkFor — 세 경우', () => {
  it('후보 1개면 직결', () => {
    const r = stdictLinkFor('가닿다', fakeIndex);
    expect(r.kind).toBe('direct');
    expect(r.url).toBe(stdictViewUrl(1848));
    expect(r.codes).toEqual([1848]);
  });

  it('후보 여러 개면 검색', () => {
    const r = stdictLinkFor('도중', fakeIndex);
    expect(r.kind).toBe('search');
    expect(r.url).toBe(stdictSearchUrl('도중'));
    expect(r.codes).toEqual([413053, 87940, 87941]);
  });

  it('색인에 없으면 링크 없음', () => {
    expect(stdictLinkFor('말끝에', fakeIndex)).toEqual({ kind: 'none' });
  });

  it('색인이 없거나 빈 값이어도 링크 없음', () => {
    expect(stdictLinkFor('가닿다', null)).toEqual({ kind: 'none' });
    expect(stdictLinkFor('가닿다', undefined)).toEqual({ kind: 'none' });
    expect(stdictLinkFor('가닿다', { 가닿다: [] })).toEqual({ kind: 'none' });
  });

  it('fallback=search 이면 색인에 없어도 검색 화면으로 보낸다', () => {
    const r = stdictLinkFor('대로', fakeIndex, { fallback: 'search' });
    expect(r.kind).toBe('search');
    expect(r.url).toBe(stdictSearchUrl('대로'));
  });

  it('우는소리처럼 색인에 없는 고칠 말도 fallback이면 검색으로 보낸다', () => {
    const r = stdictLinkFor('우는소리', fakeIndex, { fallback: 'search' });
    expect(r).toEqual({
      kind: 'search',
      url: stdictSearchUrl('우는소리'),
      codes: [],
    });
  });

  it('fallback=search 여도 후보 1개면 직결을 쓴다', () => {
    const r = stdictLinkFor('가닿다', fakeIndex, { fallback: 'search' });
    expect(r.kind).toBe('direct');
    expect(r.url).toBe(stdictViewUrl(1848));
  });

  it('wordNo가 있으면 검색어와 상관없이 그 항으로 직결한다', () => {
    const r = stdictLinkFor('조사', fakeIndex, { fallback: 'search', wordNo: 78254 });
    expect(r).toEqual({
      kind: 'direct',
      url: stdictViewUrl(78254),
      codes: [78254],
    });
  });
});

describe('실제 색인 파일 대조', () => {
  const index = JSON.parse(readFileSync(INDEX_PATH, 'utf8')).entries;

  it('항목 수가 보고와 같다 (1,053)', () => {
    expect(Object.keys(index)).toHaveLength(1083);
  });

  it('확인 단어가 보고한 코드로 간다', () => {
    expect(stdictLinkFor('가닿', index)).toEqual({
      kind: 'direct',
      url: stdictViewUrl(1848),
      codes: [1848],
    });
    expect(stdictLinkFor('맞닿', index).codes).toEqual([112711]);
    expect(stdictLinkFor('외로워했', index).codes).toEqual([534021]);
    expect(stdictLinkFor('참고삼', index).codes).toEqual([487509]);
    expect(stdictLinkFor('그럴싸', index).codes).toEqual([44725]);
  });

  it('도중은 길을 가는 중간(도중04)으로 직결한다', () => {
    const r = stdictLinkFor('도중', index);
    expect(r).toEqual({
      kind: 'direct',
      url: stdictViewUrl(413054),
      codes: [413054],
    });
  });

  it('이편은 지시 대명사로 직결한다', () => {
    const r = stdictLinkFor('이편', index);
    expect(r.kind).toBe('direct');
    expect(r.codes).toEqual([469628]);
  });

  it('감색은 감의 빛깔로 직결한다', () => {
    const r = stdictLinkFor('감색', index);
    expect(r.kind).toBe('direct');
    expect(r.codes).toEqual([3336]);
  });

  it('^끝 규칙의 말끝에 등 6개는 링크 없음', () => {
    for (const w of ['말끝에', '말끝을', '말끝마다', '말끝이', '뒤끝 없', '뒤끝이 없']) {
      expect(stdictLinkFor(w, index)).toEqual({ kind: 'none' });
    }
  });
});

describe('동사·형용사 고칠 말은 사전형 표제어로 직결', () => {
  const index = JSON.parse(readFileSync(INDEX_PATH, 'utf8')).entries;

  it('잊힌→잊히다, 치러→치르다, 안쓰러워한→안쓰러워하다', () => {
    expect(stdictLinkFor('잊힌', index).url).toBe(stdictViewUrl(274297));
    expect(stdictLinkFor('치러', index).url).toBe(stdictViewUrl(493292));
    expect(stdictLinkFor('치르', index).url).toBe(stdictViewUrl(493292));
    expect(stdictLinkFor('안쓰러워한', index).url).toBe(stdictViewUrl(456367));
  });

  it('꺼렸·되뇌었·헤매었·녹록지도 사전형 표제어로 직결', () => {
    expect(stdictLinkFor('꺼렸', index).url).toBe(stdictViewUrl(404190));
    expect(stdictLinkFor('되뇌었', index).url).toBe(stdictViewUrl(412348));
    expect(stdictLinkFor('헤매었', index).url).toBe(stdictViewUrl(506207));
    expect(stdictLinkFor('녹록지', index).url).toBe(stdictViewUrl(408084));
  });

  it('깜빡이(잘못된 표현 명사)는 표제어 하나라 직결', () => {
    expect(stdictLinkFor('깜빡이', index).url).toBe(stdictViewUrl(52340));
  });

  it('불려는 동음이의어 8개라 검색 화면으로 가고, 검색어는 불리다', () => {
    const link = stdictLinkFor('불려', index, { searchWord: '불리다' });
    expect(link.kind).toBe('search');
    expect(link.url).toBe(stdictSearchUrl('불리다'));
    expect(link.codes).toHaveLength(8);
  });

  it('색인에 없는 말(헤메다)은 검색 대체 없이 링크 없음', () => {
    expect(stdictLinkFor('헤메다', index)).toEqual({ kind: 'none' });
  });
});
describe('용언 검색어는 사전형 (searchWords)', () => {
  const data = JSON.parse(readFileSync(INDEX_PATH, 'utf8'));
  const index = data.entries;

  it('검색어마다 후보가 여럿이고, 검색 화면은 사전형으로 간다', () => {
    const keys = Object.keys(data.searchWords ?? {});
    expect(keys.length).toBeGreaterThan(0);
    for (const key of keys) {
      const lemma = data.searchWords[key];
      expect(index[key].length).toBeGreaterThan(1);
      expect(lemma).not.toBe(key);
      const link = stdictLinkFor(key, index, { searchWord: lemma });
      expect(link.kind).toBe('search');
      expect(link.url).toBe(stdictSearchUrl(lemma));
    }
  });

  it('쓰여→쓰이다, 잠가→잠그다, 읽히→읽히다, 보이→보이다, 불리→불리다', () => {
    expect(data.searchWords).toMatchObject({
      쓰여: '쓰이다',
      잠가: '잠그다',
      읽히: '읽히다',
      보이: '보이다',
      불리: '불리다',
      불려: '불리다',
    });
  });
});
