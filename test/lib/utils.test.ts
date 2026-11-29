import { Slugger, stringToPermalink } from '../../src/lib/utils';

describe('Utils', () => {
  describe('stringToPermalink', () => {
    it('should return the url formatted string', () => {
      expect(stringToPermalink('Hello world')).toEqual('hello-world');
    });

    it('should escape punctuation characters', () => {
      expect(stringToPermalink('Hello, world')).toEqual('hello-world');
      expect(stringToPermalink('Hello. World!')).toEqual('hello-world');
    });

    it('should escape special characters', () => {
      expect(stringToPermalink('Hello, @@--`world')).toEqual('hello-world');
      expect(stringToPermalink('Hello /world!****')).toEqual('hello-world');
      expect(stringToPermalink('---Hello---world---')).toEqual('helloworld');
    });

    it('should keep unicode letters', () => {
      expect(stringToPermalink('Café au lait')).toEqual('café-au-lait');
    });

    it('should properly trim and handle multiple whitespaces', () => {
      expect(stringToPermalink('   Heading   with    multiple    spaces   ')).toBe('heading-with-multiple-spaces');
      expect(stringToPermalink('Heading\t\twith\ttabs')).toBe('heading-with-tabs');
      expect(stringToPermalink('\n  Heading \n with \n newlines  \n')).toBe('heading-with-newlines');
    });
  });

  describe('Slugger', () => {
    it('should add numeric suffixes to duplicates', () => {
      const slugger = new Slugger();
      expect(['a', 'a', 'a-1', 'a'].map(slug => slugger.slug(slug))).toEqual(['a', 'a-1', 'a-1-1', 'a-2']);
    });
  });
});
