/**
 * Markdown → HTML for the docs pages.
 *
 * Highlighting happens here, at build time, so pages ship no highlighter.
 * Heading ids follow GitHub's anchor rules, so a `#section` link that works
 * on github.com works on the site too.
 */

import { Marked, Renderer } from 'marked';
import hljs from 'highlight.js/lib/core';
import javascript from 'highlight.js/lib/languages/javascript';
import typescript from 'highlight.js/lib/languages/typescript';
import xml from 'highlight.js/lib/languages/xml';
import css from 'highlight.js/lib/languages/css';
import bash from 'highlight.js/lib/languages/bash';
import json from 'highlight.js/lib/languages/json';
import diff from 'highlight.js/lib/languages/diff';
import { escape, textOf } from './html.js';

hljs.registerLanguage('javascript', javascript);
hljs.registerLanguage('typescript', typescript);
hljs.registerLanguage('xml', xml);
hljs.registerLanguage('css', css);
hljs.registerLanguage('bash', bash);
hljs.registerLanguage('json', json);
hljs.registerLanguage('diff', diff);

const LANGUAGE_ALIASES = {
  js: 'javascript', mjs: 'javascript', javascript: 'javascript',
  ts: 'typescript', typescript: 'typescript',
  html: 'xml', xml: 'xml', svg: 'xml',
  css: 'css',
  sh: 'bash', bash: 'bash', shell: 'bash', zsh: 'bash', console: 'bash',
  json: 'json', jsonc: 'json',
  diff: 'diff',
};

/** Syntax-highlight a code sample; unknown languages are escaped as plain text. */
export function highlight(code, lang) {
  const language = LANGUAGE_ALIASES[(lang || '').toLowerCase()];
  return language ? hljs.highlight(code, { language }).value : escape(code);
}

/** A code block with a copy button; the button is wired up by the client. */
export function codeBlock(code, lang) {
  const language = LANGUAGE_ALIASES[(lang || '').toLowerCase()];
  return `<div class="code-block"><pre><code${language ? ` class="language-${language}"` : ''}>${highlight(code.replace(/\n$/, ''), lang)}</code></pre>` +
    '<button type="button" class="copy-button" data-onclick="copyCode">Copy</button></div>';
}

/** GitHub's heading-anchor algorithm, with -1, -2 suffixes for repeats. */
export function createSlugger() {
  const seen = new Map();
  return text => {
    const base = text.toLowerCase().trim()
      .replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, '')
      .replace(/ /g, '-');
    const count = seen.get(base) || 0;
    seen.set(base, count + 1);
    return count ? `${base}-${count}` : base;
  };
}

/**
 * Remove the prev/next footer the repo's Markdown carries for GitHub readers;
 * the site draws its own from the same reading order.
 */
export function stripNavFooter(source) {
  const marked = source.replace(/\n(?:---\s*\n\s*)?<!--\s*lume:nav\s*-->[\s\S]*?<!--\s*\/lume:nav\s*-->\s*$/, '\n');
  if (marked !== source) return marked;
  // Older releases had the same footer without markers.
  const lastRule = source.lastIndexOf('\n---\n');
  if (lastRule !== -1 && /Previous|Next/.test(source.slice(lastRule)) && source.length - lastRule < 400) {
    return source.slice(0, lastRule) + '\n';
  }
  return source;
}

/**
 * Drop the <!-- lume:key --> comments scripts/sync-docs.js uses to keep
 * facts current. GitHub hides them, except inside code blocks; the site
 * hides them everywhere and keeps the value between them.
 */
export function stripMarkers(source) {
  return source
    .replace(/^[ \t]*<!--\s*\/?lume:[\w-]+\s*-->[ \t]*\n/gm, '')
    .replace(/<!--\s*\/?lume:[\w-]+\s*-->/g, '');
}

/**
 * Render one Markdown document.
 *
 * @param {string} source - Markdown text
 * @param {object} options
 * @param {(href: string) => string} options.resolveLink - rewrites link targets
 * @returns {{ html: string, title: string, headings: {id: string, text: string, depth: number}[] }}
 */
export function renderMarkdown(source, { resolveLink = href => href } = {}) {
  const slug = createSlugger();
  const headings = [];
  let title = '';

  const renderer = new Renderer();

  renderer.heading = function ({ tokens, depth }) {
    const inner = this.parser.parseInline(tokens);
    const text = textOf(inner);
    const id = slug(text);
    if (depth === 1 && !title) title = text;
    if (depth === 2 || depth === 3) headings.push({ id, text, depth });
    const anchor = depth > 1 ? `<a class="heading-anchor" href="#${id}" aria-hidden="true" tabindex="-1">#</a>` : '';
    return `<h${depth} id="${id}">${inner}${anchor}</h${depth}>\n`;
  };

  renderer.code = ({ text, lang }) => codeBlock(text, (lang || '').split(/\s/)[0]);

  renderer.link = function ({ href, title: linkTitle, tokens }) {
    const target = resolveLink(href);
    const external = /^https?:\/\//.test(target);
    const attrs = [`href="${escape(target)}"`];
    if (linkTitle) attrs.push(`title="${escape(linkTitle)}"`);
    if (external) attrs.push('rel="noopener"');
    return `<a ${attrs.join(' ')}>${this.parser.parseInline(tokens)}</a>`;
  };

  renderer.image = ({ href, title: imageTitle, text }) =>
    `<img src="${escape(resolveLink(href))}" alt="${escape(text)}"${imageTitle ? ` title="${escape(imageTitle)}"` : ''} loading="lazy">`;

  renderer.table = function (token) {
    return `<div class="table-scroll">${Renderer.prototype.table.call(this, token)}</div>\n`;
  };

  const md = new Marked({ gfm: true, renderer });
  const htmlOut = md.parse(stripMarkers(stripNavFooter(source)));
  return { html: htmlOut, title, headings };
}
