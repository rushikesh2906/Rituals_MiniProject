import React, { useState } from 'react';
import { resolveApiAssetUrl } from '../utils/api';

interface ResilientFoodImageProps {
  src: string;
  alt: string;
  title: string;
  className?: string;
}

export const ResilientFoodImage: React.FC<ResilientFoodImageProps> = ({
  src,
  alt,
  title,
  className = 'w-full h-full object-cover',
}) => {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className="w-full h-full bg-gradient-to-br from-light-surface-container to-light-surface-container-highest flex flex-col items-center justify-center p-4 text-center"
        role="img"
        aria-label={alt}
      >
        <span className="material-symbols-outlined text-3xl text-light-primary mb-1" aria-hidden="true">
          restaurant
        </span>
        <span className="font-title text-xs font-semibold text-light-on-surface line-clamp-1">
          {title}
        </span>
      </div>
    );
  }

  return (
    <img
      src={resolveApiAssetUrl(src)}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
