/**
 * Marks the "On this page" link for the section being read. Returns a
 * function that stops it, for when the page is replaced.
 */

import { state, effect } from 'lume-js';

export function trackHeadings(toc) {
  if (!toc || !('IntersectionObserver' in window)) return () => {};

  const links = [...toc.querySelectorAll('[data-toc-link]')];
  const headings = links.map(link => document.getElementById(link.dataset.tocLink)).filter(Boolean);
  const reading = state({ current: headings[0]?.id ?? null });
  const visible = new Set();

  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) visible.add(entry.target.id);
      else visible.delete(entry.target.id);
    }
    // The first heading still on screen, in document order.
    const first = headings.find(h => visible.has(h.id));
    if (first) reading.current = first.id;
  }, { rootMargin: '0px 0px -60% 0px' });

  headings.forEach(h => observer.observe(h));

  const stop = effect(() => {
    for (const link of links) {
      if (link.dataset.tocLink === reading.current) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  });

  return () => {
    observer.disconnect();
    stop();
  };
}
