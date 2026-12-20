import { useEffect, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface TopAppBarProps {
  /** Navigation icon button (back arrow) shown before the title. */
  leading?: ReactNode;
  /** Title text or element, shown in Material's title-large style. */
  title: ReactNode;
  /** Action icon buttons and chips on the right. */
  trailing?: ReactNode;
  /** Width of the inner row, matching the page body. */
  innerClassName?: string;
}

/**
 * Material 3 small top app bar (https://m3.material.io/components/top-app-bar):
 * 64px tall on the surface colour, and on surface-container once the page
 * scrolls under it, instead of a drop shadow.
 */
export default function TopAppBar({ leading, title, trailing, innerClassName }: TopAppBarProps) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 0);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      data-scrolled={scrolled || undefined}
      className="sticky top-0 z-10 bg-surface transition-colors duration-200 ease-standard data-[scrolled]:bg-surface-container"
    >
      <div className={cn('mx-auto flex h-16 w-full max-w-lg items-center gap-1 px-1 sm:px-4 md:max-w-3xl', innerClassName)}>
        {leading}
        <div className={cn('min-w-0 flex-1 truncate text-title-large text-on-surface', !leading && 'pl-3 sm:pl-0')}>{title}</div>
        {trailing && <div className="flex shrink-0 items-center gap-1 pr-1 sm:pr-0">{trailing}</div>}
      </div>
    </header>
  );
}
