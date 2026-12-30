/** The parts we use of Spotify's embedded player: https://developer.spotify.com/documentation/embeds/references/iframe-api */
export type SpotifyController = {
  loadUri: (uri: string) => void;
  play: () => void;
  pause: () => void;
  resume: () => void;
  destroy: () => void;
  addListener: (event: "ready" | "playback_update", listener: (e: { data: { isPaused: boolean; position: number; duration: number } }) => void) => void;
};
type SpotifyApi = {
  createController: (
    element: HTMLElement,
    options: { uri: string; width: string; height: string },
    onCreated: (controller: SpotifyController) => void
  ) => void;
};

declare global {
  interface Window {
    onSpotifyIframeApiReady?: (api: SpotifyApi) => void;
  }
}

const TIMEOUT_MS = 10_000;
let loading: Promise<SpotifyApi> | null = null;

/** Fetches Spotify's player code, once. Only call this after someone presses play: it's the first Spotify hears of them. */
export function loadSpotifyPlayer(): Promise<SpotifyApi> {
  loading ??= new Promise<SpotifyApi>((resolve, reject) => {
    const script = document.createElement("script");
    const fail = () => {
      loading = null; // So pressing play again tries again.
      script.remove();
      reject(new Error("Spotify’s player didn’t load"));
    };
    const timer = setTimeout(fail, TIMEOUT_MS);
    window.onSpotifyIframeApiReady = (api) => {
      clearTimeout(timer);
      resolve(api);
    };
    script.src = "https://open.spotify.com/embed/iframe-api/v1";
    script.async = true;
    script.onerror = () => {
      clearTimeout(timer);
      fail();
    };
    document.body.appendChild(script);
  });
  return loading;
}
