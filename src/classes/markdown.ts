import { promises as fs } from 'fs';
import { Slugger, stringToPermalink } from '../lib/utils.js';
import { isFileValid } from '../lib/file.js';
import { replaceTag } from '../lib/tags.js';
import { INDEX_TAG } from '../constants.js';

interface ParsedHeading {
  textHeading: string;
  linkPermalink: string;
  indents: number;
  detectedStyle: string;
}

export class MarkdownParser {
  /**
   * The MarkDown filename
   */
  private file: string;

  private fileCache: string;

  /**
   * Container for the list of links
   */
  private links: string[];

  /**
   * Depth of how many headings should be parsed, where 4 means h4, and maximum should be 5
   */
  public depth = 4;

  /**
   * Default title of the index
   */
  private title = '## Index\n\n';

  constructor(file: string) {
    if (!isFileValid(file)) {
      throw new Error('File is not valid');
    }

    this.file = file;
    this.fileCache = '';
    this.links = [];
  }

  /**
   * Set the index title
   * @param title Text for the title
   */
  setTitle(title: string): void {
    this.title = `## ${title}\n\n`;
  }

  /**
   * Set the depth for the generator
   * @param depth The depth value, a number between 2 and 5
   */
  setDepth(depth: number): void {
    if (depth < 2 || depth > 5) {
      throw new Error('Depth value not valid');
    }

    this.depth = depth;
  }

  /**
   * Goes through each line passed, and filters out everything that is not an
   * heading within the defined range
   * @param lines The array of lines found in the document
   * @returns The filtered out array
   */
  getHeadings(lines: string[]): string[] {
    const regex = new RegExp(`^#{2,${this.depth}}\\s.+`);
    return lines.filter(line => regex.test(line));
  }

  /**
   * Parse a text and try to find if it's a numbered list item or not
   * @param text The heading to parse
   * @returns The style according to the type
   */
  getListStyle(text: string): string {
    const regex = /^(\d+\.\s)/;
    const match = text.match(regex);
    if (match) {
      return match[1];
    }

    return '- ';
  }

  /**
   * Will parse the headings and return the links format with indentation in base of the heading
   * @param links The list of headings to parse
   * @returns The list of links
   */
  parseHeadings(links: string[]): string[] {
    const currentTitle = this.title.replace(/##\s/gim, '').toLocaleLowerCase().trim();
    const slugger = new Slugger();
    const parsed: ParsedHeading[] = [];

    for (const heading of links) {
      const textHeading: string = heading.replace(/\s+/g, ' ').replace(/^#+\s/, '');
      const linkPermalink = slugger.slug(stringToPermalink(textHeading));
      if (textHeading.toLocaleLowerCase() === 'index' || textHeading.toLocaleLowerCase() === currentTitle) {
        continue;
      }

      // Only count the leading hashes, so that titles like "C# basics" don't affect the indentation
      const hashes = heading.match(/^#*/)?.[0].length ?? 0;
      const indents = hashes <= 2 ? 0 : hashes - 2;
      parsed.push({
        textHeading,
        linkPermalink,
        indents,
        detectedStyle: this.getListStyle(textHeading),
      });
    }

    // Group sibling headings at each nesting level under their current parent
    const siblingGroups: number[][] = [];
    const activeGroupByLevel = new Map<number, number[]>();
    for (let i = 0; i < parsed.length; i++) {
      const level = parsed[i].indents;
      for (const openLevel of activeGroupByLevel.keys()) {
        if (openLevel > level) {
          activeGroupByLevel.delete(openLevel);
        }
      }
      let group = activeGroupByLevel.get(level);
      if (!group) {
        group = [];
        siblingGroups.push(group);
        activeGroupByLevel.set(level, group);
      }
      group.push(i);
    }

    // Only emit a Markdown ordered list when every sibling in a group forms a contiguous
    // 1-based sequence of 2+ headings with non-empty text after the number; otherwise fall
    // back to bullets so non-sequential or mixed numbered headings keep their original labels
    const useOrderedMarker = new Set<number>();
    for (const group of siblingGroups) {
      if (group.length < 2) {
        continue;
      }
      const isSequentialNumberedList = group.every((entryIndex, position) => {
        const entry = parsed[entryIndex];
        const expectedMarker = `${position + 1}. `;
        return (
          entry.detectedStyle === expectedMarker && entry.textHeading.slice(expectedMarker.length).trim().length > 0
        );
      });
      if (isSequentialNumberedList) {
        for (const entryIndex of group) {
          useOrderedMarker.add(entryIndex);
        }
      }
    }

    // Track each open ancestor's marker width so nested items under ordered markers
    // (e.g. "1. " = 3 chars, "10. " = 4 chars) satisfy CommonMark list-nesting rules
    const ancestorWidths: number[] = [];
    return parsed.map((entry, index) => {
      const listStyle = useOrderedMarker.has(index) ? entry.detectedStyle : '- ';
      let indentSpaces = 0;
      for (let level = 0; level < entry.indents; level++) {
        indentSpaces += ancestorWidths[level] ?? 2;
      }
      ancestorWidths[entry.indents] = listStyle.length;
      ancestorWidths.length = entry.indents + 1;

      // Only numbered headings rendered as ordered items carry their list marker in the text
      const linkText = listStyle === '- ' ? entry.textHeading : entry.textHeading.slice(listStyle.length);
      return `${' '.repeat(indentSpaces)}${listStyle}[${linkText}](#${entry.linkPermalink})`;
    });
  }

  /**
   * Main function parser that reads the file and returns list of links
   * @returns The list of links
   * @throws An Error exception
   */
  async parse(): Promise<string[]> {
    try {
      const data = await fs.readFile(this.file);
      const decoded = data.toString('utf8');
      this.fileCache = decoded;
      const lines = decoded.replace(/\r\n|\r/g, '\n').split('\n');
      const markdown: string[] = [];
      // The fence that opened the current code block (e.g. "```" or "~~~~"), or null if not in a code block
      let openFence: string | null = null;
      for (const line of lines) {
        const fence = line.match(/^\s*(`{3,}|~{3,})(.*)$/);
        if (openFence === null) {
          if (fence && !(fence[1][0] === '`' && fence[2].includes('`'))) {
            openFence = fence[1];
          } else {
            markdown.push(line);
          }
        } else if (fence && fence[1][0] === openFence[0] && fence[1].length >= openFence.length && !fence[2].trim()) {
          // A closing fence must use the same character, be at least as long, and have no info string
          openFence = null;
        }
      }
      const links = this.getHeadings(markdown);
      this.links = this.parseHeadings(links);
      return this.links;
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(error.message);
      }
      return [];
    }
  }

  /**
   * Save the ouput of the links in a file
   * @param outputFile The filename where to store the output
   * @throws An Error exception
   * @returns The resolved await fs function
   */
  async toFile(outputFile: string): Promise<void> {
    this.fileCache = '';
    const data = `${this.title}${this.links.join('\n')}`;
    try {
      await fs.writeFile(outputFile, data);
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(error.message);
      }
    }
  }

  /**
   * Check if the source file should be updated: it needs headings to index, or the index tags
   * to be already in the document (so an outdated index can be emptied)
   * @returns True if replaceOriginal will update the file
   */
  canReplaceOriginal(): boolean {
    return (
      this.links.length > 0 ||
      (this.fileCache.includes(`<!-- ${INDEX_TAG}-start -->`) && this.fileCache.includes(`<!-- ${INDEX_TAG}-end -->`))
    );
  }

  /**
   * Replace the original source file by adding the index between the custom tags.
   * The file is left untouched if there are no headings and no index tags
   * @returns void
   * @throws An Error exception
   */
  async replaceOriginal(): Promise<void> {
    if (!this.canReplaceOriginal()) {
      this.fileCache = '';
      return;
    }
    try {
      const data = `${this.title}${this.links.join('\n')}`;
      const fileData = replaceTag(this.fileCache, INDEX_TAG, data);
      await fs.writeFile(this.file, fileData);
      this.fileCache = '';
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(error.message);
      }
    }
  }

  /**
   * Get the output of the parse and it returns it as a string
   * @returns The full output data
   */
  toView(): string {
    this.fileCache = '';
    return `${this.title}${this.links.join('\n')}`;
  }
}
