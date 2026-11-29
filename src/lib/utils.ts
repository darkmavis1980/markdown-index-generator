/**
 * @description Normalize a string from url compatible, eg: "This is a string" -> "this-is-a-string"
 * @param {string} string Source string
 * @returns {string}
 */

export function stringToPermalink(string: string): string {
  return string
    .trim()
    .replace(/<[^>]*>/g, '') // Remove all html tags
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // Replace [text](link) with text
    .replace(/`([^`]+)`/g, '$1') // Replace `code` with code
    .replace(/\s+/g, ' ') // Replace multiple whitespaces with a single space
    .replace(/(-)+\1+/g, '')
    .replace(/\s/g, '-')
    .replace(/[^\p{L}\p{M}\p{N}_-]/gu, '') // Keep unicode letters, marks and numbers, like GitHub does
    .replace(/-$/, '') // remove trailing -
    .toLowerCase();
}

/**
 * @description Keeps track of the generated permalinks, and makes duplicates unique by adding
 * a numeric suffix like GitHub does, eg: "example", "example-1", "example-2"
 */
export class Slugger {
  private occurrences = new Map<string, number>();

  slug(permalink: string): string {
    let result = permalink;
    if (this.occurrences.has(permalink)) {
      let count = this.occurrences.get(permalink) ?? 0;
      do {
        count++;
        result = `${permalink}-${count}`;
      } while (this.occurrences.has(result));
      this.occurrences.set(permalink, count);
    }
    this.occurrences.set(result, 0);
    return result;
  }
}
