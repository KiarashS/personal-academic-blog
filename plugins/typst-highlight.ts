import type { HLJSApi, Language, Mode } from 'highlight.js';

/**
 * Typst for highlight.js, which has none of its own: what colours a `typ`
 * fence. (`typst` is drawn, not shown; see typst.ts.)
 *
 * Typst is three languages that open into one another: markup, code after a
 * `#`, and maths between dollars. Each is a list of modes here, and the
 * brackets that lead from one to the next are what the lists share. Names that
 * are neither called nor keywords are left in the text's colour, as the other
 * languages' are.
 */
const KEYWORDS =
  'let set show import include as in if else for while break continue return context and or not';

export function typst(hljs: HLJSApi): Language {
  const name = '[a-zA-Z_][\\w-]*';
  const reserved = KEYWORDS.split(' ').join('|');
  const keywords = {
    $pattern: name,
    keyword: KEYWORDS,
    literal: 'none auto true false',
  };

  // Filled in below: each refers to the others.
  const markup: Mode[] = [];
  const code: Mode[] = [];
  const math: Mode[] = [];

  const comments: Mode[] = [
    // Not the slashes of an address in running text.
    { scope: 'comment', begin: /(?<!:)\/\//, end: /$/ },
    { scope: 'comment', begin: /\/\*/, end: /\*\//, contains: ['self'] },
  ];
  const string: Mode = {
    scope: 'string',
    begin: '"',
    end: '"',
    contains: [hljs.BACKSLASH_ESCAPE],
  };
  const raw: Mode = {
    scope: 'string',
    variants: [
      { begin: /```/, end: /```/ },
      { begin: /`/, end: /`/ },
    ],
  };
  const number: Mode = {
    scope: 'number',
    begin: /(?<![\w-])\d+(?:\.\d+)?(?:e[+-]?\d+)?(?:pt|mm|cm|in|em|fr|deg|rad|%)?/,
  };
  const called: Mode = {
    scope: 'title.function',
    begin: new RegExp(`(?<![\\w-])(?!(?:${reserved})(?![\\w-]))${name}(?=[(\\[])`),
  };
  // Taken whole, so that a keyword inside a longer name is not coloured, and
  // left in the text's colour.
  const plain: Mode = {
    begin: new RegExp(`(?<![\\w-])(?!(?:${reserved}|none|auto|true|false)(?![\\w-]))${name}`),
  };
  const label: Mode = { scope: 'symbol', begin: /<[a-zA-Z][\w:.-]*>/ };

  const parentheses: Mode = { begin: /\(/, end: /\)/, keywords, contains: code };
  const braces: Mode = { begin: /\{/, end: /\}/, keywords, contains: code };
  const content: Mode = { begin: /\[/, end: /\]/, contains: markup };
  const equation: Mode = { begin: /\$/, end: /\$/, contains: math };

  /** Code in markup or maths: a statement to the end of its line, or one expression. */
  const embedded: Mode[] = [
    {
      begin: new RegExp(`#(?=(?:${reserved})\\b)`),
      end: /$|;|(?=\])/,
      keywords,
      contains: code,
    },
    { begin: /#(?=[({"[])/, end: /(?<=[)}\]"])/, contains: [parentheses, braces, string, content] },
    {
      begin: new RegExp(`#(?=${name})`),
      end: /(?=[^\w.([-])|(?=\.(?![a-zA-Z_]))|$/,
      contains: [called, plain, parentheses, content],
    },
  ];

  code.push(
    ...comments,
    string,
    raw,
    number,
    called,
    plain,
    label,
    parentheses,
    braces,
    content,
    equation,
  );
  math.push(...comments, string, number, called, ...embedded);
  markup.push(
    ...comments,
    { begin: /\\./ },
    raw,
    ...embedded,
    equation,
    label,
    { scope: 'symbol', begin: /@[a-zA-Z][\w:-]*/ },
    { scope: 'section', begin: /^\s*=+ /, end: /$|(?=<)/, contains: [...embedded, equation] },
    { scope: 'strong', begin: /(?<!\w)\*(?=\S)/, end: /\*|$/ },
    { scope: 'emphasis', begin: /(?<!\w)_(?=\S)/, end: /_|$/ },
    { ...content },
  );

  return { name: 'Typst', aliases: ['typ'], contains: markup };
}
