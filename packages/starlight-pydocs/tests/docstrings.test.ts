import { describe, expect, test } from 'vitest';

import type { DocstringMarkdownItem, DocstringRenderResult, RenderedDocstrings } from '../lib/docstrings.ts';
import {
  assembleRenderedDocstrings,
  collectDocstringMarkdown,
  docstringHeadings,
  mergeDocstringHeadings,
  findUnparsedSections,
  mergeInitDocstrings,
  renderedDeprecation,
  renderedSectionBlock,
  renderedSectionBody,
  renderedSectionEntry,
  returnEntryName,
} from '../lib/docstrings.ts';
import type { PageHeading, PageModel } from '../lib/model.ts';
import type { GriffeDump } from '../lib/types.ts';
import { loadFixtureDump } from './helpers.ts';

function itemsFor(items: DocstringMarkdownItem[], objectPath: string): DocstringMarkdownItem[] {
  return items.filter((item) => item.objectPath === objectPath);
}

describe('collectDocstringMarkdown', () => {
  test('collects every prose string of the fixture package', async () => {
    const items = collectDocstringMarkdown(await loadFixtureDump('demopkg'));
    expect(items.length).toBeGreaterThan(20);
    // Private members are in the dump too: `<Autodoc>` may name anything, so
    // collection is deliberately unfiltered.
    expect(items.some((item) => item.objectPath.startsWith('demopkg._internal'))).toBe(true);
  });

  test('collects the text body of a section', async () => {
    const items = collectDocstringMarkdown(await loadFixtureDump('demopkg'));
    const body = itemsFor(items, 'demopkg.report.Report.generate').find((item) => item.slot === 'body');
    expect(body?.markdown).toContain('Render the report');
  });

  test('collects parameter descriptions as entries, indexed in order', async () => {
    const items = collectDocstringMarkdown(await loadFixtureDump('demopkg'));
    const entries = itemsFor(items, 'demopkg.report.generate_report').filter((item) => item.slot === 'entry');
    expect(entries.length).toBeGreaterThanOrEqual(4);
    // Indices are per section, so `parameters` numbers its own entries 0, 1, 2.
    const parameters = entries.filter((entry) => entry.sectionIndex === entries[0]?.sectionIndex);
    expect(parameters.map((entry) => entry.index)).toEqual([...parameters.keys()]);
  });

  test('fences doctest example blocks and leaves prose pairs alone', async () => {
    const items = collectDocstringMarkdown(await loadFixtureDump('demopkg'));
    const blocks = itemsFor(items, 'demopkg').filter((item) => item.slot === 'block');
    expect(blocks.length).toBeGreaterThan(0);
    expect(blocks.some((block) => block.markdown.startsWith('```python\n>>>'))).toBe(true);
    expect(blocks.some((block) => !block.markdown.startsWith('```'))).toBe(true);
  });

  test('routes a Deprecated admonition to the deprecation slot', async () => {
    const items = collectDocstringMarkdown(await loadFixtureDump('demopkg'));
    const deprecated = itemsFor(items, 'demopkg.report.old_generate').filter((item) => item.slot === 'deprecated');
    expect(deprecated).toHaveLength(1);
    expect(deprecated[0]?.sectionIndex).toBe(-1);
    expect(deprecated[0]?.markdown).toContain('Since 0.3');
  });

  test('keeps admonition prose as a body', async () => {
    const items = collectDocstringMarkdown(await loadFixtureDump('demopkg'));
    const note = itemsFor(items, 'demopkg.report.Report.generate').filter((item) => item.slot === 'body');
    expect(note.length).toBeGreaterThan(1);
  });

  test('skips blank strings', () => {
    const dump: GriffeDump = {
      pkg: {
        kind: 'module',
        name: 'pkg',
        path: 'pkg',
        docstring: { value: '', parsed: [{ kind: 'text', value: '   ' }] },
      },
    };
    expect(collectDocstringMarkdown(dump)).toEqual([]);
  });

  test('visits each object once', () => {
    const dump: GriffeDump = {
      pkg: {
        kind: 'module',
        name: 'pkg',
        path: 'pkg',
        docstring: { value: 'x', parsed: [{ kind: 'text', value: 'one' }] },
        members: {
          child: {
            kind: 'attribute',
            name: 'child',
            path: 'pkg.child',
            docstring: { value: 'y', parsed: [{ kind: 'text', value: 'two' }] },
          },
        },
      },
      'pkg.child': {
        kind: 'attribute',
        name: 'child',
        path: 'pkg.child',
        docstring: { value: 'y', parsed: [{ kind: 'text', value: 'two' }] },
      },
    };
    expect(collectDocstringMarkdown(dump)).toHaveLength(2);
  });
});

/** A render result with no headings, for items that never ask for them. */
function html(value: string): DocstringRenderResult {
  return { html: value, headings: [] };
}

describe('assembleRenderedDocstrings', () => {
  const items: DocstringMarkdownItem[] = [
    { objectPath: 'pkg.f', sectionIndex: 0, slot: 'body', index: 0, markdown: 'a', wantsHeadings: true },
    { objectPath: 'pkg.f', sectionIndex: 1, slot: 'entry', index: 0, markdown: 'b', wantsHeadings: false },
    { objectPath: 'pkg.f', sectionIndex: 1, slot: 'entry', index: 2, markdown: 'c', wantsHeadings: false },
    { objectPath: 'pkg.f', sectionIndex: 2, slot: 'block', index: 1, markdown: 'd', wantsHeadings: false },
    { objectPath: 'pkg.f', sectionIndex: -1, slot: 'deprecated', index: 0, markdown: 'e', wantsHeadings: false },
  ];
  const rendered = assembleRenderedDocstrings(items, [
    html('<p>a</p>'),
    html('<p>b</p>'),
    html('<p>c</p>'),
    html('<pre>d</pre>'),
    html('<p>e</p>'),
  ]);

  test('puts each piece where the accessors look for it', () => {
    expect(renderedSectionBody(rendered, 'pkg.f', 0)).toBe('<p>a</p>');
    expect(renderedSectionEntry(rendered, 'pkg.f', 1, 0)).toBe('<p>b</p>');
    expect(renderedSectionEntry(rendered, 'pkg.f', 1, 2)).toBe('<p>c</p>');
    expect(renderedSectionBlock(rendered, 'pkg.f', 2, 1)).toBe('<pre>d</pre>');
    expect(renderedDeprecation(rendered, 'pkg.f')).toBe('<p>e</p>');
  });

  test('missing pieces read as empty strings', () => {
    expect(renderedSectionBody(rendered, 'pkg.f', 9)).toBe('');
    expect(renderedSectionEntry(rendered, 'pkg.f', 1, 5)).toBe('');
    expect(renderedSectionBlock(rendered, 'pkg.missing', 0, 0)).toBe('');
    expect(renderedDeprecation(rendered, 'pkg.missing')).toBe('');
  });

  test('drops empty renders instead of storing them', () => {
    const sparse = assembleRenderedDocstrings(items, [html(''), html('<p>b</p>')]);
    expect(renderedSectionBody(sparse, 'pkg.f', 0)).toBe('');
    expect(renderedSectionEntry(sparse, 'pkg.f', 1, 0)).toBe('<p>b</p>');
  });

  test('survives a round trip through JSON', () => {
    const parsed = JSON.parse(JSON.stringify(rendered)) as typeof rendered;
    expect(renderedSectionEntry(parsed, 'pkg.f', 1, 2)).toBe('<p>c</p>');
  });

  test('collects headings only from items that asked for them', () => {
    const withHeading: DocstringMarkdownItem[] = [
      { objectPath: 'pkg.g', sectionIndex: 0, slot: 'body', index: 0, markdown: 'text', wantsHeadings: true },
      // An admonition shares the `body` slot but never contributes to the page ToC.
      { objectPath: 'pkg.g', sectionIndex: 1, slot: 'body', index: 0, markdown: 'note', wantsHeadings: false },
    ];
    const heading: PageHeading = { depth: 2, slug: 'overview', text: 'Overview' };
    const asideHeading: PageHeading = { depth: 2, slug: 'inside-the-aside', text: 'Inside the aside' };
    const result = assembleRenderedDocstrings(withHeading, [
      { html: '<h2 id="overview">Overview</h2>', headings: [heading] },
      { html: '<h2 id="inside-the-aside">Inside the aside</h2>', headings: [asideHeading] },
    ]);
    expect(docstringHeadings(result, 'pkg.g')).toEqual([heading]);
  });

  test('concatenates headings from several text sections in docstring order', () => {
    const twoTextSections: DocstringMarkdownItem[] = [
      { objectPath: 'pkg.h', sectionIndex: 0, slot: 'body', index: 0, markdown: 'first', wantsHeadings: true },
      { objectPath: 'pkg.h', sectionIndex: 2, slot: 'body', index: 0, markdown: 'second', wantsHeadings: true },
    ];
    const first: PageHeading = { depth: 2, slug: 'first', text: 'First' };
    const second: PageHeading = { depth: 2, slug: 'second', text: 'Second' };
    const result = assembleRenderedDocstrings(twoTextSections, [
      { html: '<h2 id="first">First</h2>', headings: [first] },
      { html: '<h2 id="second">Second</h2>', headings: [second] },
    ]);
    expect(docstringHeadings(result, 'pkg.h')).toEqual([first, second]);
  });
});

describe('docstringHeadings', () => {
  test('reads back an empty array when the object has none', () => {
    expect(docstringHeadings({ objects: {} }, 'pkg.missing')).toEqual([]);
  });
});

describe('mergeDocstringHeadings', () => {
  const memberHeadings: PageHeading[] = [{ depth: 2, slug: 'pkg.thing', text: 'thing' }];

  function pageFor(canonicalPath: string): PageModel {
    return {
      slug: 'api/pkg',
      title: 'pkg',
      modulePath: 'pkg',
      object: { canonicalPath, path: canonicalPath } as unknown as PageModel['object'],
      headings: memberHeadings,
      children: [],
      parent: undefined,
    };
  }

  test('puts the docstring headings first and nests the members under an API heading', () => {
    const proseHeading: PageHeading = { depth: 2, slug: 'overview', text: 'Overview' };
    const rendered = assembleRenderedDocstrings(
      [{ objectPath: 'pkg', sectionIndex: 0, slot: 'body', index: 0, markdown: 'x', wantsHeadings: true }],
      [{ html: '<h2 id="overview">Overview</h2>', headings: [proseHeading] }],
    );
    expect(mergeDocstringHeadings(pageFor('pkg'), rendered, 'API')).toEqual([
      proseHeading,
      { depth: 2, slug: 'pkg--api', text: 'API' },
      { depth: 3, slug: 'pkg.thing', text: 'thing' },
    ]);
  });

  test('adds no API heading when the page has no member headings', () => {
    const proseHeading: PageHeading = { depth: 2, slug: 'overview', text: 'Overview' };
    const rendered: RenderedDocstrings = { objects: { pkg: { headings: [proseHeading] } } };
    expect(mergeDocstringHeadings({ ...pageFor('pkg'), headings: [] }, rendered, 'API')).toEqual([proseHeading]);
  });

  test('still nests the members under the API heading when the docstring has no headings', () => {
    expect(mergeDocstringHeadings(pageFor('pkg'), { objects: {} }, 'API')).toEqual([
      { depth: 2, slug: 'pkg--api', text: 'API' },
      { depth: 3, slug: 'pkg.thing', text: 'thing' },
    ]);
  });
});

describe('returnEntryName', () => {
  const name = (value: string) => ({ cls: 'ExprName', name: value });

  test('drops a name that duplicates the annotation (google `str: text`)', () => {
    expect(returnEntryName('str', name('str'))).toBe('');
  });

  test('drops a name matching the last segment of a dotted annotation', () => {
    const path = { cls: 'ExprAttribute', values: [name('pathlib'), name('Path')] };
    expect(returnEntryName('Path', path)).toBe('');
  });

  test('keeps a real name', () => {
    expect(returnEntryName('count', name('int'))).toBe('count');
  });

  test('keeps a name with no annotation, and handles a missing name', () => {
    expect(returnEntryName('result', null)).toBe('result');
    expect(returnEntryName(undefined, name('int'))).toBe('');
    expect(returnEntryName('', name('int'))).toBe('');
  });
});

describe('mergeInitDocstrings', () => {
  const text = (value: string) => ({ kind: 'text', value });
  const params = { kind: 'parameters', value: [{ name: 'name', description: 'Who to greet.' }] };
  const init = (parsed: unknown[]) => ({
    kind: 'function',
    name: '__init__',
    path: 'pkg.A.__init__',
    docstring: { value: 'Make one.', parsed },
  });
  const dumpWith = (classDocstring: unknown, initMember: unknown): GriffeDump =>
    ({
      pkg: {
        kind: 'module',
        name: 'pkg',
        path: 'pkg',
        members: {
          A: { kind: 'class', name: 'A', path: 'pkg.A', docstring: classDocstring, members: { __init__: initMember } },
        },
      },
    }) as unknown as GriffeDump;
  const classOf = (dump: GriffeDump) => dump['pkg']?.members?.['A'];

  test("moves the __init__ sections onto the end of the class's own", () => {
    const dump = mergeInitDocstrings(
      dumpWith({ value: 'A thing.', parsed: [text('A thing.')] }, init([text('Make one.'), params])),
    );
    expect(classOf(dump)?.docstring?.parsed).toEqual([text('A thing.'), text('Make one.'), params]);
    expect(classOf(dump)?.members?.['__init__']?.docstring?.parsed).toEqual([]);
  });

  test('gives a class with no docstring the __init__ docstring', () => {
    const dump = mergeInitDocstrings(dumpWith(undefined, init([params])));
    expect(classOf(dump)?.docstring).toEqual({ value: '', parsed: [params] });
  });

  test('changes nothing when __init__ has no parsed docstring', () => {
    const own = { value: 'A thing.', parsed: [text('A thing.')] };
    const dump = mergeInitDocstrings(dumpWith(own, { kind: 'function', name: '__init__', path: 'pkg.A.__init__' }));
    expect(classOf(dump)?.docstring).toEqual(own);
  });

  test('keeps the raw text, and leaves a deprecation on __init__', () => {
    const deprecated = { kind: 'deprecated', value: { version: '1.5', description: 'The x argument.' } };
    const dump = mergeInitDocstrings(
      dumpWith({ value: 'A thing.', parsed: [text('A thing.')], lineno: 3 }, init([params, deprecated])),
    );
    expect(classOf(dump)?.docstring).toEqual({
      value: 'A thing.',
      parsed: [text('A thing.'), params],
      lineno: 3,
    });
    expect(classOf(dump)?.members?.['__init__']?.docstring?.parsed).toEqual([deprecated]);
  });
});

describe('findUnparsedSections', () => {
  const body = (objectPath: string, markdown: string): DocstringMarkdownItem => ({
    objectPath,
    sectionIndex: 0,
    slot: 'body',
    index: 0,
    markdown,
  });

  test('finds sections of each other style left in the prose', () => {
    const items = [
      body('pkg.sphinx', 'Greet someone.\n\n:param name: who to greet.\n:returns: the greeting.'),
      body('pkg.numpy', 'Greet someone.\n\nParameters\n----------\nname : str\n    Who to greet.'),
      // Griffe's google parser reads `Args:` as a header and leaves the underline.
      body('pkg.underline', '----\n    name: Who to greet.'),
      body('pkg.plain', 'Greet someone.\n\nIt is 10:30, and `a:b` is not a field list.'),
    ];
    expect(findUnparsedSections(items, 'google')).toEqual([
      { style: 'sphinx', count: 1, examples: ['pkg.sphinx'] },
      { style: 'numpy', count: 2, examples: ['pkg.numpy', 'pkg.underline'] },
    ]);
  });

  test('ignores Markdown headings, indented code and objects the site does not render', () => {
    const items = [
      body('pkg.heading', 'Intro.\n\nNotes\n-----\nSome markdown heading.'),
      body('pkg.setext', 'Intro.\n\nUsage\n-----\n  Run it.'),
      body('pkg.indented', 'Intro.\n\n    :param x: indented code block example'),
      body('pkg._vendor.x', ':param x: vendored'),
    ];
    expect(findUnparsedSections(items, 'google', new Set(['pkg.heading', 'pkg.setext', 'pkg.indented']))).toEqual([]);
  });

  test('finds google sections under another style, and skips the configured one', () => {
    const items = [body('pkg.google', 'Greet someone.\n\nArgs:\n    name: Who to greet.')];
    expect(findUnparsedSections(items, 'numpy')).toEqual([{ style: 'google', count: 1, examples: ['pkg.google'] }]);
    expect(findUnparsedSections(items, 'google')).toEqual([]);
  });

  test('counts an object once and lists at most three examples', () => {
    const items = ['a', 'b', 'c', 'd'].flatMap((name) => [
      body(`pkg.${name}`, ':param x: one.'),
      body(`pkg.${name}`, ':param y: two.'),
    ]);
    expect(findUnparsedSections(items, 'google')).toEqual([
      { style: 'sphinx', count: 4, examples: ['pkg.a', 'pkg.b', 'pkg.c'] },
    ]);
  });

  test('ignores markup inside code', () => {
    const items = [body('pkg.f', 'Example:\n\n```rst\n:param x: one.\n```\n\nInline `:param y: two.`')];
    expect(findUnparsedSections(items, 'google')).toEqual([]);
  });

  test('ignores parameter descriptions and other slots', () => {
    const items: DocstringMarkdownItem[] = [{ ...body('pkg.f', ':param x: one.'), slot: 'entry' }];
    expect(findUnparsedSections(items, 'google')).toEqual([]);
  });
});
