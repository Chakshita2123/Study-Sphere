import { useEffect, useState } from 'react';
import { cn } from '../../lib/utils';

interface UserAvatarProps {
  name?: string;
  avatarUrl?: string;
  className?: string;
  fallbackClassName?: string;
}

export function UserAvatar({
  name,
  avatarUrl,
  className,
  fallbackClassName,
}: UserAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [avatarUrl]);

  const initials = (name ?? 'S')
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  if (avatarUrl && !imgFailed) {
    return (
      <img
        src={avatarUrl}
        alt={name ? `${name} avatar` : 'User avatar'}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={cn('object-cover', className)}
      />
    );
  }

  return (
    <span className={cn('flex items-center justify-center', className, fallbackClassName)}>
      {initials || 'S'}
    </span>
  );
}
