import { replaceTag, replaceBlock, findFirstParagraph } from '../../src/lib/tags';

describe('tags.ts', () => {
  describe('findFirstParagraph (Function)', () => {
    it('should add the index tag', () => {
      const mockContent = `# Some title\n\nA paragraph\n## Subtitle\nSome text\n`;

      const result = findFirstParagraph(mockContent);
      expect(result).toContain('<!-- index-start -->');
      expect(result).toContain('<!-- index-end -->');
    });

    it('should not pull content from below H2 headings', () => {
      const mockContent = `# Test\n\n## A\n\nSome H2 text that should not be pulled to heading\n\n### B - not pulled\n\nSome H3 text not pulled to heading\n\n## C\n\n### D - H3 should not be pulled because parent H2 has no text`;

      const result = findFirstParagraph(mockContent);
      expect(result).toContain('## A\n\nSome H2 text that should not be pulled to heading');
      expect(result).toContain('## C\n\n### D - H3 should not be pulled because parent H2 has no text');
      expect(result).not.toContain('## ASome H2 text');
      expect(result).not.toContain('## C### D');
    });

    it('should return the text untouched if there are no headings below the H1', () => {
      const mockContent = `# Some title\n\nA paragraph\n`;

      expect(findFirstParagraph(mockContent)).toEqual(mockContent);
    });

    it('should add the index tag before the first H3 if there is no H2 heading', () => {
      const mockContent = `# Some title\n\nA paragraph\n\n### Only an H3\n`;

      expect(findFirstParagraph(mockContent)).toEqual(
        `# Some title\n\nA paragraph\n\n<!-- index-start -->\n<!-- index-end -->\n\n### Only an H3\n`,
      );
    });

    it('should skip the headings inside of code blocks', () => {
      const mockContent = [
        '# Some title',
        '',
        '```md',
        '## Fake heading',
        '```',
        '',
        '~~~~',
        '~~~',
        '## Another fake heading',
        '~~~~',
        '',
        '## Real heading',
      ].join('\n');

      const result = findFirstParagraph(mockContent);
      expect(result).toContain('<!-- index-start -->\n<!-- index-end -->\n\n## Real heading');
      expect(result.match(/index-start/g)).toHaveLength(1);
    });

    it('should handle CR-only line endings', () => {
      const mockContent = `# Title\r\r\`\`\`\r## Fake\r\`\`\`\r\r### Real heading\rBody\r`;

      expect(findFirstParagraph(mockContent)).toEqual(
        `# Title\r\r\`\`\`\r## Fake\r\`\`\`\r\r<!-- index-start -->\n<!-- index-end -->\n\n### Real heading\rBody\r`,
      );
    });

    it('should handle windows line endings', () => {
      const mockContent = `# Some title\r\n\r\n\`\`\`\r\n## Fake\r\n\`\`\`\r\n\r\n## Real\r\n`;

      expect(findFirstParagraph(mockContent)).toContain('<!-- index-start -->\n<!-- index-end -->\n\n## Real');
    });
  });

  describe('replacetag (Function)', () => {
    it('should replace the content', () => {
      const mockContent = `# Some Title\n      <!-- test-start -->\n      <!-- test-end -->\n      Some test`;
      const result = replaceTag(mockContent, 'test', 'hello');
      expect(result).toContain('hello');
    });

    it('should throw an error if a tag is missing', () => {
      const mockContent = `# Some Title\n      <!-- test-start -->\n      Some test`;

      expect(() => replaceTag(mockContent, 'test', 'hello')).toThrow();

      const mockContent2 = `# Some Title\n      Some test`;

      expect(() => replaceTag(mockContent2, 'test', 'hello')).toThrow();
    });

    it('should add the index tags before the first H2 if they are missing', () => {
      const mockContent = `# Some Title\n\n## Subtitle\n\nSome text`;
      const result = replaceTag(mockContent, 'index', '## Index\n\n- [Subtitle](#subtitle)');

      expect(result).toContain('<!-- index-start -->\n## Index\n\n- [Subtitle](#subtitle)\n<!-- index-end -->');
      expect(result).toContain('## Subtitle');
    });

    it('should throw instead of mangling the content if the index tags cannot be placed', () => {
      const mockContent = `# Some Title\n\n\`\`\`md\n## Only in a code block\n\`\`\`\n`;

      expect(() => replaceTag(mockContent, 'index', '## Index\n\n- [Some link](#some-link)')).toThrow(
        /Could not find where to add the index/,
      );
    });
  });
  describe('replaceBlock (Function)', () => {
    it('should remove the block from the content', () => {
      const mockContent = `# Some Title
      \`\`\`
      Find Me
      \`\`\`
      Some test`;
      const result = replaceBlock(mockContent, '```');
      expect(result).not.toContain('Find Me');
    });

    it('should not remove everything else', () => {
      const mockContent = `# Some Title
      \`\`\`
      Find Me
      \`\`\`
      Some test`;
      const result = replaceBlock(mockContent, '```');
      expect(result).toContain('Some test');
    });

    it('should remove every instance of the block from the content', () => {
      const mockContent = `# Some Title
      \`\`\`
      Find Me
      \`\`\`
      ---
      \`\`\`
      Find Me
      \`\`\`
      Some test`;
      const result = replaceBlock(mockContent, '```');
      expect(result).not.toContain('Find Me');
    });
  });
});
