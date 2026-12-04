// src/editor/theme.js — VaultPad's code colors.
//
// CodeMirror's parser labels every piece of code with a "tag": keyword, string, comment…
// A HighlightStyle says which color each tag gets. Instead of fixed colors we use
// CSS variables (var(--syn-…)), defined in styles.css once for light and once for dark.
// So switching the theme recolors the code too, with no JavaScript at all.

import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags as t } from '@lezer/highlight';

const vaultpadHighlightStyle = HighlightStyle.define([
    { tag: [t.keyword, t.modifier, t.controlKeyword, t.operatorKeyword], color: 'var(--syn-keyword)' },
    { tag: [t.string, t.special(t.string), t.regexp], color: 'var(--syn-string)' },
    { tag: [t.number, t.bool, t.null, t.atom], color: 'var(--syn-number)' },
    { tag: [t.comment, t.lineComment, t.blockComment], color: 'var(--syn-comment)', fontStyle: 'italic' },
    { tag: [t.function(t.variableName), t.function(t.propertyName)], color: 'var(--syn-function)' },
    { tag: [t.typeName, t.className, t.namespace], color: 'var(--syn-type)' },
    { tag: [t.propertyName, t.attributeName], color: 'var(--syn-property)' },
    { tag: [t.tagName, t.angleBracket], color: 'var(--syn-tag)' },
    { tag: [t.operator, t.punctuation, t.bracket], color: 'var(--syn-punctuation)' },
    { tag: t.invalid, color: 'var(--danger)' },

    // Markdown: make writing look like writing.
    { tag: t.heading1, fontWeight: '700', fontSize: '1.4em' },
    { tag: t.heading2, fontWeight: '700', fontSize: '1.2em' },
    { tag: [t.heading3, t.heading4, t.heading5, t.heading6], fontWeight: '700' },
    { tag: t.strong, fontWeight: '700' },
    { tag: t.emphasis, fontStyle: 'italic' },
    { tag: t.strikethrough, textDecoration: 'line-through' },
    { tag: t.link, color: 'var(--accent)', textDecoration: 'underline' },
    { tag: t.url, color: 'var(--syn-string)' },
    { tag: t.quote, color: 'var(--text-muted)', fontStyle: 'italic' },
    { tag: t.monospace, fontFamily: "'Cascadia Code', Consolas, monospace" },
    { tag: [t.processingInstruction, t.meta], color: 'var(--syn-comment)' }, // the #, *, ` symbols
]);

// basicSetup already has a default style, but only as a FALLBACK (used when no other
// style is present). Adding ours (not a fallback) means ours wins.
export const vaultpadHighlighting = syntaxHighlighting(vaultpadHighlightStyle);
