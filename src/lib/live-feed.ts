const feeds = new Map<string, Promise<any>>();

/** Fetch a live feed once per build and share it between pages. A failed request is not kept, so the next page retries. */
export function fetchFeed(url: string, init?: RequestInit): Promise<any> {
  let feed = feeds.get(url);
  if (!feed) {
    feed = fetch(url, init).then(res => res.ok ? res.json() : null);
    feeds.set(url, feed);
    feed.then(data => data || feeds.delete(url), () => feeds.delete(url));
  }
  return feed;
}
