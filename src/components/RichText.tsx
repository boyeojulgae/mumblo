// Shows the HTML Mastodon sends as text with working links:
// web links open in the browser, @mentions and #hashtags open inside Mumblo,
// and :custom_emoji: are drawn as pictures.

import { router } from 'expo-router';
import { Fragment, memo, type ReactNode } from 'react';
import { Image, Linking, Text, type StyleProp, type TextStyle } from 'react-native';

import type { Emoji, Status } from '@/lib/mastodon';

type Node = { kind: 'text'; text: string } | { kind: 'link'; href: string; cls: string; children: Node[] } | { kind: 'br' } | { kind: 'para' };

const ENTITIES: Record<string, string> = { lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', amp: '&', '#39': "'" };
const decode = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) => {
    if (ENTITIES[e]) return ENTITIES[e];
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return m;
  });

const attr = (tag: string, name: string) => tag.match(new RegExp(`${name}\\s*=\\s*"([^"]*)"`, 'i'))?.[1] ?? '';

// A small parser for the few tags Mastodon uses in posts
function parse(html: string): Node[] {
  const root: Node[] = [];
  const stack: { children: Node[]; tag: string }[] = [{ children: root, tag: 'root' }];
  let hidden = 0; // inside <span class="invisible"> (the hidden "https://" of shortened links)
  let skip = 0; // inside the "RE: link" line Mastodon adds for quotes
  let first = true;
  const re = /<\/?([a-zA-Z0-9]+)[^>]*>|[^<]+/g;
  let m: RegExpExecArray | null;
  const spanStack: string[] = [];
  while ((m = re.exec(html))) {
    const tok = m[0];
    const top = stack[stack.length - 1];
    if (!m[1]) {
      if (!hidden && !skip) top.children.push({ kind: 'text', text: decode(tok) });
      continue;
    }
    const name = m[1].toLowerCase();
    const closing = tok[1] === '/';
    if (name === 'br') {
      if (!skip) top.children.push({ kind: 'br' });
    } else if (name === 'p') {
      if (!closing) {
        if (attr(tok, 'class').includes('quote-inline')) skip++;
        else if (!first) root.push({ kind: 'para' });
        first = false;
      } else if (skip) skip--;
    } else if (name === 'span') {
      if (!closing) {
        const cls = attr(tok, 'class');
        spanStack.push(cls);
        if (cls.includes('invisible')) hidden++;
      } else {
        const cls = spanStack.pop() ?? '';
        if (cls.includes('invisible')) hidden--;
        if (cls.includes('ellipsis') && !hidden && !skip) top.children.push({ kind: 'text', text: '…' });
      }
    } else if (name === 'a') {
      if (!closing) {
        const link: Node = { kind: 'link', href: decode(attr(tok, 'href')), cls: attr(tok, 'class'), children: [] };
        if (!skip) top.children.push(link);
        stack.push({ children: link.children, tag: 'a' });
      } else if (stack.length > 1) stack.pop();
    }
  }
  return root;
}

const plain = (nodes: Node[]): string => nodes.map((n) => (n.kind === 'text' ? n.text : n.kind === 'link' ? plain(n.children) : '')).join('');

function withEmoji(text: string, emojis: Emoji[], size: number, key: string): ReactNode {
  if (!emojis.length || !text.includes(':')) return text;
  const map = new Map(emojis.map((e) => [e.shortcode, e]));
  const parts = text.split(/(:[a-zA-Z0-9_]+:)/);
  return parts.map((p, i) => {
    const e = p.length > 2 && p[0] === ':' && p[p.length - 1] === ':' ? map.get(p.slice(1, -1)) : undefined;
    return e ? <Image key={`${key}-${i}`} source={{ uri: e.static_url || e.url }} style={{ width: size, height: size }} accessibilityLabel={p} /> : <Fragment key={`${key}-${i}`}>{p}</Fragment>;
  });
}

type Props = {
  html: string;
  emojis?: Emoji[];
  mentions?: Status['mentions'];
  style?: StyleProp<TextStyle>;
  linkColor: string;
  emojiSize?: number;
  numberOfLines?: number;
  onPress?: () => void;
};

export const RichText = memo(function RichText({ html, emojis = [], mentions = [], style, linkColor, emojiSize = 20, numberOfLines, onPress }: Props) {
  const nodes = parse(html);
  // Drop trailing blank lines
  while (nodes.length && nodes[nodes.length - 1].kind !== 'text' && nodes[nodes.length - 1].kind !== 'link') nodes.pop();

  const openLink = (n: Extract<Node, { kind: 'link' }>) => {
    const label = plain(n.children);
    if (n.cls.includes('mention') && !n.cls.includes('hashtag')) {
      const m = mentions?.find((x) => x.url === n.href);
      if (m) return router.push({ pathname: '/profile/[id]', params: { id: m.id } });
    }
    if (n.cls.includes('hashtag') || label.startsWith('#')) {
      return router.push({ pathname: '/tag/[name]', params: { name: label.replace(/^#/, '') } });
    }
    Linking.openURL(n.href).catch(() => {});
  };

  const render = (list: Node[], prefix: string): ReactNode[] =>
    list.map((n, i) => {
      const key = `${prefix}${i}`;
      if (n.kind === 'text') return <Fragment key={key}>{withEmoji(n.text, emojis, emojiSize, key)}</Fragment>;
      if (n.kind === 'br') return <Fragment key={key}>{'\n'}</Fragment>;
      if (n.kind === 'para') return <Fragment key={key}>{'\n\n'}</Fragment>;
      return (
        <Text key={key} style={{ color: linkColor }} onPress={() => openLink(n)} suppressHighlighting={false}>
          {render(n.children, `${key}-`)}
        </Text>
      );
    });

  return (
    <Text style={style} numberOfLines={numberOfLines} onPress={onPress}>
      {render(nodes, '')}
    </Text>
  );
});

// Display names can hold :custom_emoji: too
export function EmojiText({ text, emojis, size = 16, style, numberOfLines }: { text: string; emojis?: Emoji[]; size?: number; style?: StyleProp<TextStyle>; numberOfLines?: number }) {
  return (
    <Text style={style} numberOfLines={numberOfLines}>
      {withEmoji(text, emojis ?? [], size, 'n')}
    </Text>
  );
}
