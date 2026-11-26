import { createElement, type HTMLAttributes } from 'react';
import s from './Card.module.css';

type Props = HTMLAttributes<HTMLElement> & {
  variant?: 'feature' | 'edge' | 'ember';
  pad?: 'md' | 'sm' | 'none';
  large?: boolean;
  as?: 'div' | 'section' | 'article' | 'li';
};

export function Card({ variant = 'feature', pad = 'md', large, as: Tag = 'div', className, ...rest }: Props) {
  const c = [s.card, s[variant], s[`pad-${pad}`], large && s.large, className].filter(Boolean).join(' ');
  return createElement(Tag, { className: c, ...rest });
}
