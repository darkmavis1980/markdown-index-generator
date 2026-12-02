import { MarkdownParser } from './classes/markdown.js';
import { Flags } from './interfaces/types.js';
import { DEFAULT_VALUES } from './constants.js';

export { MarkdownParser } from './classes/markdown.js';

export const MarkdownIndexGenerator = async(file: string, flags?: Flags) => {
  if (!flags) {
    flags = {...DEFAULT_VALUES};
  }

  if (!file) {
    throw 'Missing file to parse';
  }

  const parser = new MarkdownParser(file);

  if (flags?.depth) {
    parser.setDepth(flags.depth);
  }

  if (flags?.title) {
    parser.setTitle(flags.title);
  }

  await parser.parse();

  if (flags?.output) {
    await parser.toFile(flags.output);
    console.log(`File ${flags.output} saved!`);
    return process.exit(0);
  }

  if (!flags?.dryRun) {
    if (!parser.canReplaceOriginal()) {
      console.log(`File ${file} not updated: no headings found`);
      return process.exit(0);
    }
    try {
      await parser.replaceOriginal();
    } catch (error) {
      console.error(`File ${file} not updated: ${error instanceof Error ? error.message : error}`);
      return process.exit(1);
    }
    console.log(`File ${file} updated!`);
    return process.exit(0);
  }

  if (flags?.dryRun) {
    console.log('--- Begin MarkDown ---');
    console.log(parser.toView());
    console.log('--- End Markdown ---');
  }
}

export default MarkdownIndexGenerator;