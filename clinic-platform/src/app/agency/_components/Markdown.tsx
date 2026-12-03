/**
 * A small Markdown renderer for docs/SOPs.md (headings, paragraphs, lists, tables,
 * blockquotes, rules, bold, italic, code and links). Server-only; no HTML is passed through.
 */
import type { ReactNode } from "react";

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");
}

function inline(text: string, keyBase: string): ReactNode[] {
  const out: ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let last = 0;
  let i = 0;
  for (const match of text.matchAll(pattern)) {
    const token = match[0];
    if (match.index! > last) out.push(text.slice(last, match.index));
    const key = `${keyBase}-${i++}`;
    if (token.startsWith("**")) out.push(<strong key={key} className="font-medium text-fg">{inline(token.slice(2, -2), key)}</strong>);
    else if (token.startsWith("`")) out.push(<code key={key} className="rounded bg-raised px-1 py-0.5 text-[0.8125rem] [overflow-wrap:anywhere]">{token.slice(1, -1)}</code>);
    else if (token.startsWith("[")) {
      const [, label, href] = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/) ?? [];
      const safe = /^(#|https?:\/\/|\/)/.test(href ?? "") ? href : "#";
      out.push(
        <a key={key} href={safe} className="text-fg underline underline-offset-2" {...(safe.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {})}>
          {inline(label, key)}
        </a>,
      );
    } else out.push(<em key={key}>{inline(token.slice(1, -1), key)}</em>);
    last = match.index! + token.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

type ListItem = { text: string; children: ListItem[] };

function parseList(lines: string[], ordered: boolean): ListItem[] {
  const items: ListItem[] = [];
  const marker = ordered ? /^(\s*)\d+\.\s+(.*)$/ : /^(\s*)[-*]\s+(.*)$/;
  let baseIndent = -1;
  for (const line of lines) {
    const m = line.match(/^(\s*)(?:\d+\.|[-*])\s+(.*)$/);
    if (m) {
      const indent = m[1].length;
      if (baseIndent < 0) baseIndent = indent;
      if (indent <= baseIndent && marker.test(line)) {
        items.push({ text: m[2], children: [] });
        continue;
      }
      const parent = items.at(-1);
      if (parent) parent.children.push({ text: m[2], children: [] });
      continue;
    }
    const parent = items.at(-1);
    if (parent) {
      const lastChild = parent.children.at(-1);
      if (lastChild) lastChild.text += ` ${line.trim()}`;
      else parent.text += ` ${line.trim()}`;
    }
  }
  return items;
}

function List({ items, ordered, k }: { items: ListItem[]; ordered: boolean; k: string }) {
  const Tag = ordered ? "ol" : "ul";
  return (
    <Tag className={`my-3 flex flex-col gap-1 pl-6 ${ordered ? "list-decimal" : "list-disc"} marker:text-muted`}>
      {items.map((item, i) => (
        <li key={i} className="pl-1">
          {inline(item.text, `${k}-${i}`)}
          {item.children.length > 0 && <List items={item.children} ordered={false} k={`${k}-${i}`} />}
        </li>
      ))}
    </Tag>
  );
}

export function Markdown({ source }: { source: string }) {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;
  const isListLine = (l: string) => /^\s*(\d+\.|[-*])\s+/.test(l);

  while (i < lines.length) {
    const line = lines[i];
    const k = `b${i}`;
    if (!line.trim()) {
      i++;
      continue;
    }
    const heading = line.match(/^(#{1,4})\s+(.*)$/);
    if (heading) {
      const level = heading[1].length;
      const text = heading[2];
      const id = slugify(text);
      const cls = {
        1: "text-2xl font-medium",
        2: "mt-12 scroll-mt-6 border-t border-line pt-8 text-xl font-medium",
        3: "mt-8 scroll-mt-6 text-base font-medium",
        4: "mt-6 text-sm font-medium",
      }[level];
      const Tag = `h${Math.min(level + 1, 6)}` as "h2";
      blocks.push(<Tag key={k} id={id} className={cls}>{inline(text, k)}</Tag>);
      i++;
      continue;
    }
    if (/^---+\s*$/.test(line)) {
      i++;
      continue;
    }
    if (line.startsWith("|")) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i].startsWith("|")) {
        if (!/^\|[\s:|-]+\|?\s*$/.test(lines[i])) rows.push(lines[i].replace(/^\||\|\s*$/g, "").split("|").map((c) => c.trim()));
        i++;
      }
      const [head, ...body] = rows;
      blocks.push(
        <div key={k} className="my-4 overflow-x-auto rounded-lg border border-line">
          <table className="w-full text-left text-sm">
            <thead className="bg-raised text-muted">
              <tr>{head.map((c, j) => <th key={j} className="px-3 py-2 font-normal">{inline(c, `${k}h${j}`)}</th>)}</tr>
            </thead>
            <tbody>
              {body.map((r, ri) => (
                <tr key={ri} className="border-t border-line align-top">
                  {r.map((c, j) => <td key={j} className="px-3 py-2">{inline(c, `${k}r${ri}c${j}`)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }
    if (line.startsWith(">")) {
      const quote: string[] = [];
      while (i < lines.length && lines[i].startsWith(">")) quote.push(lines[i++].replace(/^>\s?/, ""));
      const paras = quote.join("\n").split(/\n\s*\n/);
      blocks.push(
        <blockquote key={k} className="my-4 rounded-lg border border-line bg-raised px-4 py-3 text-sm">
          {paras.map((para, j) => (
            <p key={j} className={j ? "mt-3" : ""}>
              {para.split("\n").map((l, li) => (
                <span key={li} className="block">{inline(l, `${k}q${j}-${li}`)}</span>
              ))}
            </p>
          ))}
        </blockquote>,
      );
      continue;
    }
    if (isListLine(line)) {
      const ordered = /^\s*\d+\./.test(line);
      const chunk: string[] = [];
      while (i < lines.length && lines[i].trim() && (isListLine(lines[i]) || /^\s{2,}\S/.test(lines[i]))) chunk.push(lines[i++]);
      blocks.push(<List key={k} items={parseList(chunk, ordered)} ordered={ordered} k={k} />);
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|\||>|---)/.test(lines[i]) && !isListLine(lines[i])) para.push(lines[i++].trim());
    blocks.push(<p key={k} className="my-3">{inline(para.join(" "), k)}</p>);
  }
  return <>{blocks}</>;
}
