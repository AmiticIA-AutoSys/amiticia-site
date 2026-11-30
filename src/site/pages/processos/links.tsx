import { Fragment, type ReactNode } from "react";

export const linkClass = "font-semibold text-foreground underline underline-offset-4 hover:text-brand-cyan";

/** Puts links where a `{name}` stands in a line of copy. */
export const withLinks = (text: string, links: Record<string, ReactNode>): ReactNode[] =>
  text.split(/(\{\w+\})/).map((part, i) => {
    const name = /^\{(\w+)\}$/.exec(part)?.[1];
    return <Fragment key={i}>{name && name in links ? links[name] : part}</Fragment>;
  });
