import { INDEX_TAG } from '../constants.js';

/**
 * Finds the first heading that can be part of the index (H2 to H6), skipping fenced code blocks,
 * and adds the index tags right before it
 * @param text The text to process
 * @returns The updated text, or the original text if there is no such heading
 */
export const findFirstParagraph = (text: string): string => {
  // The fence that opened the current code block (e.g. "```" or "~~~~"), or null if not in a code block
  let openFence: string | null = null;
  // Match each line with its line break, supporting LF, CRLF and CR-only line endings like MarkdownParser.parse()
  const lineRegex = /([^\r\n]*)(?:\r\n|\r|\n|$)/g;
  let match: RegExpExecArray | null;
  while ((match = lineRegex.exec(text)) !== null && match[0] !== '') {
    const offset = match.index;
    const line = match[1];
    const fence = line.match(/^\s*(`{3,}|~{3,})(.*)$/);
    if (openFence === null) {
      if (fence && !(fence[1][0] === '`' && fence[2].includes('`'))) {
        openFence = fence[1];
      } else if (/^#{2,6}\s+\S/.test(line)) {
        return `${text.slice(0, offset)}<!-- ${INDEX_TAG}-start -->\n<!-- ${INDEX_TAG}-end -->\n\n${text.slice(offset)}`;
      }
    } else if (fence && fence[1][0] === openFence[0] && fence[1].length >= openFence.length && !fence[2].trim()) {
      // A closing fence must use the same character, be at least as long, and have no info string
      openFence = null;
    }
  }

  return text;
};

/**
 * It replace the content of a given tag from a source string
 *
 * @param source The text to replace
 * @param tag The tag to find
 * @param content The content to replace in between the tags
 * @returns The parsed string
 */
export const replaceTag = (source: string, tag: string, content: string): string => {
  const start = `<!-- ${tag}-start -->`;
  const end = `<!-- ${tag}-end -->`;
  let tagStartPosition = source.indexOf(start);
  let tagEndPosition = source.indexOf(end);
  if (tagStartPosition === -1 || tagEndPosition === -1) {
    if (tag === INDEX_TAG) {
      source = findFirstParagraph(source);
      tagStartPosition = source.indexOf(start);
      tagEndPosition = source.indexOf(end);
      // No heading to place the tags before, so bail out instead of slicing the content with -1 indexes
      if (tagStartPosition === -1 || tagEndPosition === -1) {
        throw new Error(
          `Could not find where to add the index, add the <!-- ${tag}-start --> and <!-- ${tag}-end --> tags in the document!`,
        );
      }
    } else {
      throw new Error(`You must add the ${tag} tags in the document!`);
    }
  }

  const preTagContent = source.slice(0, tagStartPosition + start.length);
  const postTagContent = source.slice(tagEndPosition);
  return `${preTagContent}\n${content}\n${postTagContent}`;
};

/**
 * Takes a string as an input and remove the content in between the blocks
 *
 * @param source The source text to replace
 * @param block The block of repeated code to encapsulate content
 * @returns The replaced string
 */
export const replaceBlock = (source: string, block: string): string => {
  const regex = new RegExp(`${block}(.+?)${block}`, 'gms');
  return source.replace(regex, '');
};
