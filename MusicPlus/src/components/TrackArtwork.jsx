import { useEffect, useState } from 'react';
import { Music2 } from 'lucide-react';

export function TrackArtwork({ src, alt, iconClassName = 'h-5 w-5' }) {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [src]);

  if (!src || hasError) {
    return (
      <div className="flex h-full w-full items-center justify-center text-zinc-500">
        <Music2 className={iconClassName} />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setHasError(true)}
      className="h-full w-full object-cover"
    />
  );
}
