import { promises as fs } from 'fs';
import os from 'os';
import path from 'path';
import { vi } from 'vitest';
import { MarkdownIndexGenerator } from '../src/index.js';

const createTempFile = async (content: string, name = 'temp.md'): Promise<string> => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'md-index-'));
  const file = path.join(dir, name);
  await fs.writeFile(file, content);
  return file;
};

describe('MarkdownIndexGenerator', () => {
  beforeEach(() => {
    console.log = vi.fn();
    // process.exit is stubbed out, otherwise the output/replace flows would kill the test run
    vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  it('should show the generated menu', async () => {
    await MarkdownIndexGenerator('./test/__mocks__/test.md', { dryRun: true });
    expect(console.log).toHaveBeenCalledWith('--- Begin MarkDown ---');
    expect(console.log).toHaveBeenCalledWith(expect.stringContaining('Index'));
    expect(console.log).toHaveBeenCalledWith(expect.stringContaining('[Heading 2](#heading-2)'));
    expect(console.log).toHaveBeenCalledWith(expect.stringContaining('- [Sub sub heading 4](#sub-sub-heading-4)'));
    expect(console.log).toHaveBeenCalledWith('--- End Markdown ---');
  });

  it('should show the generated menu, but only at depth 2', async () => {
    await MarkdownIndexGenerator('./test/__mocks__/test.md', { depth: 2, dryRun: true});
    expect(console.log).toHaveBeenCalledWith('--- Begin MarkDown ---');
    expect(console.log).toHaveBeenCalledWith(expect.stringContaining('[Heading 2](#heading-2)'));
    expect(console.log).toHaveBeenCalledWith(expect.not.stringContaining('- [Sub sub heading 4](#sub-sub-heading-4)'));
    expect(console.log).toHaveBeenCalledWith('--- End Markdown ---');
  });

  it('should show the generated menu, and contain a custom title', async () => {
    await MarkdownIndexGenerator('./test/__mocks__/test.md', { title: 'test', depth: 2, dryRun: true });
    expect(console.log).toHaveBeenCalledWith('--- Begin MarkDown ---');
    expect(console.log).toHaveBeenCalledWith(expect.not.stringContaining('Index'));
    expect(console.log).toHaveBeenCalledWith(expect.stringContaining('[Heading 2](#heading-2)'));
    expect(console.log).toHaveBeenCalledWith(expect.not.stringContaining('- [Sub sub heading 4](#sub-sub-heading-4)'));
    expect(console.log).toHaveBeenCalledWith('--- End Markdown ---');
  });

  it('should throw if no file is passed', async () => {
    await expect(MarkdownIndexGenerator('')).rejects.toEqual('Missing file to parse');
  });

  it('should update the source file when no flags are passed', async () => {
    const file = await createTempFile(
      ['# Main Title', '', '<!-- index-start -->', '<!-- index-end -->', '', '## Heading 2', '', 'Some text'].join(
        '\n',
      ),
    );

    await MarkdownIndexGenerator(file);

    const updated = await fs.readFile(file, 'utf8');
    expect(updated).toContain('- [Heading 2](#heading-2)');
    expect(console.log).toHaveBeenCalledWith(`File ${file} updated!`);
    expect(process.exit).toHaveBeenCalledWith(0);
  });

  it('should write the index to the output file when the output flag is passed', async () => {
    const output = path.join(await fs.mkdtemp(path.join(os.tmpdir(), 'md-index-')), 'output.md');

    await MarkdownIndexGenerator('./test/__mocks__/test.md', { output });

    const saved = await fs.readFile(output, 'utf8');
    expect(saved).toContain('## Index');
    expect(saved).toContain('- [Heading 2](#heading-2)');
    expect(console.log).toHaveBeenCalledWith(`File ${output} saved!`);
    expect(process.exit).toHaveBeenCalledWith(0);
  });

  it.each([
    ['no headings', 'Just some text\nwith two lines and more content here\n'],
    ['only an H1', '# Main Title\n\nParagraph one with a lot of text.\n\nParagraph two.\n'],
  ])('should leave the source file untouched when it has %s', async (_, content) => {
    const file = await createTempFile(content);

    await MarkdownIndexGenerator(file);

    expect(await fs.readFile(file, 'utf8')).toEqual(content);
    expect(console.log).toHaveBeenCalledWith(`File ${file} not updated: no headings found`);
    expect(process.exit).toHaveBeenCalledWith(0);
  });

  it('should add the index before the first H3 when there is no H2', async () => {
    const file = await createTempFile('# Main Title\n\nIntro text.\n\n### Only H3\n\nBody.\n');

    await MarkdownIndexGenerator(file);

    expect(await fs.readFile(file, 'utf8')).toEqual(
      '# Main Title\n\nIntro text.\n\n<!-- index-start -->\n## Index\n\n  - [Only H3](#only-h3)\n<!-- index-end -->\n\n### Only H3\n\nBody.\n',
    );
    expect(process.exit).toHaveBeenCalledWith(0);
  });

  it('should exit with an error when the source file cannot be updated', async () => {
    console.error = vi.fn();
    const file = await createTempFile('# Main Title\n\n## Heading 2\n');
    vi.spyOn(fs, 'writeFile').mockRejectedValueOnce(new Error('EACCES: permission denied'));

    await MarkdownIndexGenerator(file);

    expect(console.error).toHaveBeenCalledWith(`File ${file} not updated: EACCES: permission denied`);
    expect(process.exit).toHaveBeenCalledWith(1);
  });
});
