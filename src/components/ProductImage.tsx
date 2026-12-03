import { useEffect, useState } from 'react';
import { Package } from 'lucide-react';

interface ProductImageProps {
  src?: string;
  fallbackSrc?: string;
  alt: string;
  className?: string;
}

export function ProductImage({ src, fallbackSrc, alt, className = '' }: ProductImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [fallbackFailed, setFallbackFailed] = useState(false);

  useEffect(() => {
    setFailedSrc(null);
    setFallbackFailed(false);
  }, [src, fallbackSrc]);

  const primaryFailed = !src || failedSrc === src;
  const effectiveSrc = !primaryFailed
    ? src
    : fallbackSrc && fallbackSrc !== src && !fallbackFailed
    ? fallbackSrc
    : null;

  if (!effectiveSrc) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-zinc-100 text-zinc-400 p-6 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <Package className="w-8 h-8 mb-2 stroke-[1.5]" aria-hidden="true" />
        <span className="text-xs font-medium text-zinc-500 line-clamp-2 max-w-[18ch]">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={effectiveSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => {
        if (!primaryFailed) {
          setFailedSrc(src ?? null);
        } else {
          setFallbackFailed(true);
        }
      }}
      className={className}
      loading="lazy"
    />
  );
}
