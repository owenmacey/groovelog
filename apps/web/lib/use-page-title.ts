import { useEffect } from "react";

/**
 * Names the browser tab once a page's music has loaded. The server already does this for anything in
 * our database, but an album is only saved there the first time someone opens it.
 */
export function usePageTitle(title: string | undefined) {
  useEffect(() => {
    if (title) document.title = `${title} — Groovelog`;
  }, [title]);
}
