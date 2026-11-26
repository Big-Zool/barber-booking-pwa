/** Accept only same-origin app paths for ?next= redirects: one leading slash, no "//", no backslashes. */
export function safeNext(next: string | null): string | null {
  return next && /^\/(?![/\\])[^\\]*$/.test(next) ? next : null;
}
