import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { vi } from 'vitest';
import { MarkdownParser } from '../../src/classes/markdown.js';

const mockFile = './test/__mocks__/test.md';
const mockNumberedFile = './test/__mocks__/numbered.md';

/**
 * Creates a throwaway markdown file in the OS temp folder, so tests that write
 * to disk never touch the fixtures in __mocks__
 */
const createTempFile = async (content: string, name = 'temp.md'): Promise<string> => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'md-index-'));
  const file = path.join(dir, name);
  await fs.writeFile(file, content);
  return file;
};

describe('MarkdownParser (Class)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('constructor', () => {
    it('should throw an error if the file is not a markdown file', () => {
      expect(() => new MarkdownParser('somefile.txt')).toThrow('File is not valid');
    });

    it('should accept both md and mdx files', () => {
      expect(() => new MarkdownParser('somefile.md')).not.toThrow();
      expect(() => new MarkdownParser('somefile.mdx')).not.toThrow();
    });
  });

  describe('setTitle', () => {
    it('should set the title', async () => {
      const parser = new MarkdownParser(mockFile);
      parser.setTitle('Test');
      await parser.parse();
      const view = parser.toView().split('\n')[0];
      expect(view).toContain('## Test');
    });
  });

  describe('setDepth', () => {
    it('should set the depth', async () => {
      const parser = new MarkdownParser(mockFile);
      parser.setDepth(3);
      expect(parser.depth).toEqual(3);
    });

    it('should throw an error if the depth is invalid', () => {
      const parser = new MarkdownParser(mockFile);
      expect(() => {
        parser.setDepth(1);
      }).toThrow();

      expect(() => {
        parser.setDepth(6);
      }).toThrow();
    });
  });

  describe('getHeadings', () => {
    it('should filter out the non-headings lines', () => {
      const parser = new MarkdownParser(mockFile);
      const mockHeadings = ['## Heading 1', 'Some text'];
      expect(parser.getHeadings(mockHeadings).length).toEqual(1);
    });

    it('should handle headings with multiple spaces', () => {
      const parser = new MarkdownParser(mockFile);
      const mockHeadings = ['##    Heading With Extra Spaces', '## Normal Heading', 'Some text'];
      const result = parser.getHeadings(mockHeadings);
      expect(result.length).toEqual(2);
      expect(result).toContain('##    Heading With Extra Spaces');
    });
  });

  describe('getListStyle', () => {
    it('should detect numbered list items', () => {
      const parser = new MarkdownParser(mockFile);
      expect(parser.getListStyle('1. Item')).toEqual('1. ');
      expect(parser.getListStyle('2. Item')).toEqual('2. ');
      expect(parser.getListStyle('10. Item')).toEqual('10. ');
    });

    it('should return default bullet style for non-numbered items', () => {
      const parser = new MarkdownParser(mockFile);
      expect(parser.getListStyle('Normal Text')).toEqual('- ');
      expect(parser.getListStyle('- Bulleted item')).toEqual('- ');
    });
  });

  describe('parseHeadings', () => {
    it('should return the markdown links from a list of headings', () => {
      const parser = new MarkdownParser(mockFile);
      const mockHeadings = ['## Heading 1', '### Heading 2', '### Heading-3', '### Heading_4'];
      const result = parser.parseHeadings(mockHeadings);
      expect(result.length).toEqual(4);
      expect(result[0]).toEqual('- [Heading 1](#heading-1)');
      expect(result[1]).toEqual('  - [Heading 2](#heading-2)');
      expect(result[2]).toEqual('  - [Heading-3](#heading-3)');
      expect(result[3]).toEqual('  - [Heading_4](#heading_4)');
    });

    it('should properly sanitize the heading for special characters', () => {
      const parser = new MarkdownParser(mockFile);
      const mockHeadings = [
        '## Index',
        '## Heading_1 `@hello-/(world)!?`',
        '### Heading 2 `@hello-team/test-docs`',
        '## How to deploy the `@hello-team/test-docs` package to NPM',
      ];
      const result = parser.parseHeadings(mockHeadings);
      expect(result.length).toEqual(3);
      expect(result[0]).toEqual('- [Heading_1 `@hello-/(world)!?`](#heading_1-hello-world)');
      expect(result[1]).toEqual('  - [Heading 2 `@hello-team/test-docs`](#heading-2-hello-teamtest-docs)');
      expect(result[2]).toEqual(
        '- [How to deploy the `@hello-team/test-docs` package to NPM](#how-to-deploy-the-hello-teamtest-docs-package-to-npm)',
      );
    });

    it('should filter out the index heading if existing', () => {
      const parser = new MarkdownParser(mockFile);
      const mockHeadings = ['## Index', '## Heading 1', '### Heading 2'];
      const result = parser.parseHeadings(mockHeadings);
      expect(result.length).toEqual(2);
      expect(result[0]).toEqual('- [Heading 1](#heading-1)');
      expect(result[1]).toEqual('  - [Heading 2](#heading-2)');
    });

    it('should parse numbered headings', () => {
      const parser = new MarkdownParser(mockNumberedFile);
      const mockHeadings = ['## Index', '## 1. Heading 1', '## 2. Heading 2'];
      const result = parser.parseHeadings(mockHeadings);
      expect(result.length).toEqual(2);
      expect(result[0]).toEqual('1. [Heading 1](#1-heading-1)');
      expect(result[1]).toEqual('2. [Heading 2](#2-heading-2)');
    });

    it('should keep bullet list formatting for non-sequential or mixed numbered headings (issue #76)', () => {
      const parser = new MarkdownParser(mockFile);
      const mockHeadings = [
        '## 1. A',
        '### 2. B',
        '#### 3. C',
        '## 4. D',
        '### 4.1 E',
        '#### 4.1.1 F',
        '### 5. G',
        '#### 5. H',
      ];
      expect(parser.parseHeadings(mockHeadings)).toEqual([
        '- [1. A](#1-a)',
        '  - [2. B](#2-b)',
        '    - [3. C](#3-c)',
        '- [4. D](#4-d)',
        '  - [4.1 E](#41-e)',
        '    - [4.1.1 F](#411-f)',
        '  - [5. G](#5-g)',
        '    - [5. H](#5-h)',
      ]);
    });

    it('should fall back to bullets for lone, non-1-based, duplicate, zero-padded, mixed, or empty-label numbered headings', () => {
      const parser = new MarkdownParser(mockFile);
      expect(parser.parseHeadings(['## 1. Only'])).toEqual(['- [1. Only](#1-only)']);
      expect(parser.parseHeadings(['## 2025. Review', '## 2026. Roadmap'])).toEqual([
        '- [2025. Review](#2025-review)',
        '- [2026. Roadmap](#2026-roadmap)',
      ]);
      expect(parser.parseHeadings(['## 1. First', '## 1. Duplicate'])).toEqual([
        '- [1. First](#1-first)',
        '- [1. Duplicate](#1-duplicate)',
      ]);
      expect(parser.parseHeadings(['## 01. First', '## 02. Second'])).toEqual([
        '- [01. First](#01-first)',
        '- [02. Second](#02-second)',
      ]);
      expect(parser.parseHeadings(['## 1. First', '## 2. Second', '## Appendix'])).toEqual([
        '- [1. First](#1-first)',
        '- [2. Second](#2-second)',
        '- [Appendix](#appendix)',
      ]);
      expect(parser.parseHeadings(['## 1.  ', '## 2. Second'])).toEqual(['- [1. ](#1)', '- [2. Second](#2-second)']);
    });

    it('should indent nested items by parent marker width for valid sequential numbered lists', () => {
      const parser = new MarkdownParser(mockFile);
      const mockHeadings = [
        '## 1. Setup',
        '### Install',
        '### Configure',
        '## 2. Usage',
        '### 1. Basic',
        '#### Example',
        '### 2. Advanced',
      ];
      expect(parser.parseHeadings(mockHeadings)).toEqual([
        '1. [Setup](#1-setup)',
        '   - [Install](#install)',
        '   - [Configure](#configure)',
        '2. [Usage](#2-usage)',
        '   1. [Basic](#1-basic)',
        '      - [Example](#example)',
        '   2. [Advanced](#2-advanced)',
      ]);
    });

    it('should align child indentation with multi-digit ordered markers and skipped levels', () => {
      const parser = new MarkdownParser(mockFile);
      const mockHeadings = [
        ...Array.from({ length: 9 }, (_, i) => `## ${i + 1}. Step ${i + 1}`),
        '### Note 9',
        '## 10. Step 10',
        '### Note 10',
        '##### Deep Note',
      ];
      const result = parser.parseHeadings(mockHeadings);
      expect(result[8]).toEqual('9. [Step 9](#9-step-9)');
      expect(result[9]).toEqual('   - [Note 9](#note-9)');
      expect(result[10]).toEqual('10. [Step 10](#10-step-10)');
      expect(result[11]).toEqual('    - [Note 10](#note-10)');
      expect(result[12]).toEqual('      - [Deep Note](#deep-note)');
    });

    it('should not over-indent when heading levels skip from H2 to H5', () => {
      const parser = new MarkdownParser(mockFile);
      expect(parser.parseHeadings(['## 1. Setup', '##### Detail', '## 2. Usage'])).toEqual([
        '1. [Setup](#1-setup)',
        '   - [Detail](#detail)',
        '2. [Usage](#2-usage)',
      ]);
    });

    it('should preserve sequential numbered lists independently under separate parent sections', () => {
      const parser = new MarkdownParser(mockFile);
      const mockHeadings = ['## Part A', '### 1. First', '### 2. Second', '## Part B', '### 1. Alpha', '### 2. Beta'];
      expect(parser.parseHeadings(mockHeadings)).toEqual([
        '- [Part A](#part-a)',
        '  1. [First](#1-first)',
        '  2. [Second](#2-second)',
        '- [Part B](#part-b)',
        '  1. [Alpha](#1-alpha)',
        '  2. [Beta](#2-beta)',
      ]);
    });

    it('should handle headings with multiple spaces', () => {
      const parser = new MarkdownParser(mockFile);
      const mockHeadings = ['##    Heading  With   Extra    Spaces', '## Normal Heading'];
      const result = parser.parseHeadings(mockHeadings);
      expect(result.length).toEqual(2);
      expect(result[0]).toEqual('- [Heading With Extra Spaces](#heading-with-extra-spaces)');
    });

    it('should not indent a line without hashes', () => {
      const parser = new MarkdownParser(mockFile);
      const result = parser.parseHeadings(['Just a line']);
      expect(result).toEqual(['- [Just a line](#just-a-line)']);
    });

    it('should filter out headings that match the custom title', () => {
      const parser = new MarkdownParser(mockFile);
      parser.setTitle('Custom Title');
      const mockHeadings = ['## Custom Title', '## Heading 1', '### Heading 2'];
      const result = parser.parseHeadings(mockHeadings);
      expect(result.length).toEqual(2);
      expect(result[0]).toEqual('- [Heading 1](#heading-1)');
      expect(result[1]).toEqual('  - [Heading 2](#heading-2)');
    });
    it('should only count the leading hashes for the indentation', () => {
      const parser = new MarkdownParser(mockFile);
      const result = parser.parseHeadings(['## C# basics', '### Setup', '### F# and C#']);
      expect(result).toEqual(['- [C# basics](#c-basics)', '  - [Setup](#setup)', '  - [F# and C#](#f-and-c)']);
    });

    it('should not strip dashes from non numbered headings', () => {
      const parser = new MarkdownParser(mockFile);
      const result = parser.parseHeadings(['## A - B', '## - Leading dash']);
      expect(result).toEqual(['- [A - B](#a---b)', '- [- Leading dash](#--leading-dash)']);
    });

    it('should keep unicode letters in the permalinks', () => {
      const parser = new MarkdownParser(mockFile);
      const result = parser.parseHeadings(['## Café au lait', '## Überblick', '## 日本語']);
      expect(result).toEqual(['- [Café au lait](#café-au-lait)', '- [Überblick](#überblick)', '- [日本語](#日本語)']);
    });

    it('should add a numeric suffix to duplicate permalinks', () => {
      const parser = new MarkdownParser(mockFile);
      const result = parser.parseHeadings(['## Example', '## Example', '### Example', '## Example 1']);
      expect(result).toEqual([
        '- [Example](#example)',
        '- [Example](#example-1)',
        '  - [Example](#example-2)',
        '- [Example 1](#example-1-1)',
      ]);
    });
  });

  describe('parse', () => {
    it('should return a list of links', async () => {
      const parser = new MarkdownParser(mockFile);
      const result = await parser.parse();
      expect(result.length).toBeGreaterThanOrEqual(5);
      expect(result[0]).toEqual('- [Heading 2](#heading-2)');
    });

    it('should parse numbered.md fixture into a nested ordered list', async () => {
      const parser = new MarkdownParser(mockNumberedFile);
      const result = await parser.parse();
      expect(result).toEqual([
        '- [Numbered list](#numbered-list)',
        '  1. [The first](#1-the-first)',
        '  2. [The Second](#2-the-second)',
        '  3. [The Third](#3-the-third)',
      ]);
    });

    it('should handle headings with excessive whitespace', async () => {
      const parser = new MarkdownParser(mockFile);
      const result = await parser.parse();
      const headingWithSpaces = result.find(link => link.includes('Heading with spaces'));
      expect(headingWithSpaces).toBeDefined();
      expect(headingWithSpaces).toEqual('- [Heading with spaces](#heading-with-spaces)');
    });

    it('should fail if the file is not found', async () => {
      const parser = new MarkdownParser('sometest.md');
      await expect(parser.parse()).rejects.toThrow(/no such file or directory/);
    });

    it('should ignore the headings inside of a code block', async () => {
      const file = await createTempFile(
        ['# Main Title', '', '## Real Heading', '', '```md', '## Fake Heading', '```', '', '## Another Real'].join(
          '\n',
        ),
      );
      const parser = new MarkdownParser(file);
      const result = await parser.parse();
      expect(result).toEqual(['- [Real Heading](#real-heading)', '- [Another Real](#another-real)']);
    });

    it('should ignore the headings inside of a tilde code block', async () => {
      const file = await createTempFile(
        ['## Real Heading', '', '~~~bash', '## Fake Heading', '~~~', '', '## Another Real'].join('\n'),
      );
      const parser = new MarkdownParser(file);
      const result = await parser.parse();
      expect(result).toEqual(['- [Real Heading](#real-heading)', '- [Another Real](#another-real)']);
    });

    it('should only close a code block with a matching fence', async () => {
      const file = await createTempFile(
        ['## Real Heading', '', '````md', '```', '## Fake Heading', '~~~', '```', '````', '', '## Another Real'].join(
          '\n',
        ),
      );
      const parser = new MarkdownParser(file);
      const result = await parser.parse();
      expect(result).toEqual(['- [Real Heading](#real-heading)', '- [Another Real](#another-real)']);
    });

    it('should return an empty list if the failure is not an Error', async () => {
      vi.spyOn(fs, 'readFile').mockRejectedValue('a plain string rejection');
      const parser = new MarkdownParser(mockFile);
      await expect(parser.parse()).resolves.toEqual([]);
    });
  });

  describe('toView', () => {
    it('should return the title followed by the links', async () => {
      const parser = new MarkdownParser(mockFile);
      const links = await parser.parse();
      expect(parser.toView()).toEqual(`## Index\n\n${links.join('\n')}`);
    });
  });

  describe('toFile', () => {
    it('should save the index to the given file', async () => {
      const output = path.join(await fs.mkdtemp(path.join(os.tmpdir(), 'md-index-')), 'output.md');
      const parser = new MarkdownParser(mockFile);
      await parser.parse();
      await parser.toFile(output);

      const saved = await fs.readFile(output, 'utf8');
      expect(saved).toContain('## Index');
      expect(saved).toContain('- [Heading 2](#heading-2)');
    });

    it('should not touch the file if there are no headings and no index tags', async () => {
      const content = ['# Main Title', '', 'Some text'].join('\n');
      const file = await createTempFile(content);
      const parser = new MarkdownParser(file);
      await parser.parse();
      expect(parser.canReplaceOriginal()).toBe(false);
      await parser.replaceOriginal();

      expect(await fs.readFile(file, 'utf8')).toEqual(content);
    });

    it('should empty an existing index if there are no headings left', async () => {
      const file = await createTempFile(
        ['# Main Title', '', '<!-- index-start -->', '- [Old](#old)', '<!-- index-end -->', '', 'Some text'].join('\n'),
      );
      const parser = new MarkdownParser(file);
      await parser.parse();
      expect(parser.canReplaceOriginal()).toBe(true);
      await parser.replaceOriginal();

      const updated = await fs.readFile(file, 'utf8');
      expect(updated).not.toContain('- [Old](#old)');
      expect(updated).toContain('<!-- index-start -->\n## Index\n\n\n<!-- index-end -->\n\nSome text');
    });

    it('should throw an error if the file cannot be written', async () => {
      const parser = new MarkdownParser(mockFile);
      await parser.parse();
      await expect(parser.toFile('./this/folder/does/not/exist.md')).rejects.toThrow(/no such file or directory/);
    });

    it('should swallow a failure that is not an Error', async () => {
      const parser = new MarkdownParser(mockFile);
      await parser.parse();
      vi.spyOn(fs, 'writeFile').mockRejectedValue('a plain string rejection');
      await expect(parser.toFile('output.md')).resolves.toBeUndefined();
    });
  });

  describe('replaceOriginal', () => {
    it('should write the index between the existing tags', async () => {
      const file = await createTempFile(
        ['# Main Title', '', '<!-- index-start -->', '<!-- index-end -->', '', '## Heading 2', '', 'Some text'].join(
          '\n',
        ),
      );
      const parser = new MarkdownParser(file);
      await parser.parse();
      await parser.replaceOriginal();

      const updated = await fs.readFile(file, 'utf8');
      expect(updated).toContain('<!-- index-start -->\n## Index\n\n- [Heading 2](#heading-2)\n<!-- index-end -->');
      expect(updated).toContain('## Heading 2');
    });

    it('should add the tags before the first H2 if they are missing', async () => {
      const file = await createTempFile(['# Main Title', '', '## Heading 2', '', 'Some text'].join('\n'));
      const parser = new MarkdownParser(file);
      await parser.parse();
      await parser.replaceOriginal();

      const updated = await fs.readFile(file, 'utf8');
      expect(updated).toContain('<!-- index-start -->');
      expect(updated).toContain('- [Heading 2](#heading-2)');
      expect(updated).toContain('<!-- index-end -->');
    });

    it('should not touch the file if there are no headings and no index tags', async () => {
      const content = ['# Main Title', '', 'Some text'].join('\n');
      const file = await createTempFile(content);
      const parser = new MarkdownParser(file);
      await parser.parse();
      expect(parser.canReplaceOriginal()).toBe(false);
      await parser.replaceOriginal();

      expect(await fs.readFile(file, 'utf8')).toEqual(content);
    });

    it('should empty an existing index if there are no headings left', async () => {
      const file = await createTempFile(
        ['# Main Title', '', '<!-- index-start -->', '- [Old](#old)', '<!-- index-end -->', '', 'Some text'].join('\n'),
      );
      const parser = new MarkdownParser(file);
      await parser.parse();
      expect(parser.canReplaceOriginal()).toBe(true);
      await parser.replaceOriginal();

      const updated = await fs.readFile(file, 'utf8');
      expect(updated).not.toContain('- [Old](#old)');
      expect(updated).toContain('<!-- index-start -->\n## Index\n\n\n<!-- index-end -->\n\nSome text');
    });

    it('should throw an error if the file cannot be written', async () => {
      const parser = new MarkdownParser(mockFile);
      await parser.parse();
      vi.spyOn(fs, 'writeFile').mockRejectedValue(new Error('EACCES: permission denied'));
      await expect(parser.replaceOriginal()).rejects.toThrow('EACCES: permission denied');
    });

    it('should swallow a failure that is not an Error', async () => {
      const parser = new MarkdownParser(mockFile);
      await parser.parse();
      vi.spyOn(fs, 'writeFile').mockRejectedValue('a plain string rejection');
      await expect(parser.replaceOriginal()).resolves.toBeUndefined();
    });
  });
});
