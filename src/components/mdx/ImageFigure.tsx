export interface ImageFigureProps {
  /** Public URL of the image, e.g. `/uploads/2026/12/abc.webp`. */
  src: string;
  /** Alt text (accessibility). */
  alt?: string;
  /** Optional caption rendered beneath the image. */
  caption?: string;
  width?: number | string;
  height?: number | string;
}

export default function ImageFigure({
  src,
  alt = '',
  caption,
  width,
  height,
}: ImageFigureProps) {
  return (
    <figure className="my-8">
      <img
        src={src}
        alt={alt}
        width={width}
        height={height}
        loading="lazy"
        decoding="async"
        className="h-auto w-full rounded-sm border border-outline-variant"
      />
      {caption && (
        <figcaption className="mt-2 text-center font-mono text-mono-sm text-on-surface-variant">
          {caption}
        </figcaption>
      )}
    </figure>
  );
}
