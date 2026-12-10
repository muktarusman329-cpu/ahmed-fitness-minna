import type { ReactElement } from "react";
import { renderToReadableStream } from "react-dom/server";

/**
 * Server components suspend while they await data, and the legacy synchronous
 * renderer refuses to await them, so page fixtures use the streaming renderer
 * and wait for every boundary to settle before asserting on the markup.
 */
export async function renderPage(element: ReactElement): Promise<string> {
  const stream = await renderToReadableStream(element, {
    onError: (error) => {
      throw error;
    },
  });
  await stream.allReady;
  return new Response(stream).text();
}
