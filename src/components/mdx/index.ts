import type { ComponentType } from 'react';
import Callout from './Callout';
import ImageFigure from './ImageFigure';

/**
 * The whitelisted component map available inside MDX posts.
 * Anything not listed here renders as nothing (MDX's default for unknown
 * components is the lowercase HTML fallback — uppercase unknowns throw),
 * making this the security boundary for MDX content.
 */
export const mdxComponents: Record<string, ComponentType<any>> = {
  Callout,
  ImageFigure,
};

export type MdxComponentMap = typeof mdxComponents;

export { Callout, ImageFigure };
