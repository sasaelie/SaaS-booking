'use client';
import { usePathname } from 'next/navigation';

export function StagingNoticeMessage({ message }: { readonly message: string }) {
  if (usePathname() === '/') return null;
  return (
    <p className="staging-notice" role="note">
      {message}
    </p>
  );
}
