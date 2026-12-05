import { localeFromPathname } from "@/lib/i18n/paths";

/** What to do with a navigation that starts on an unprefixed URL. */
export type ExplicitJaLockAction = "allow" | "revert";

type NavigateLockEvent = {
  destination: { url: string };
  navigationType: string;
  cancelable: boolean;
  preventDefault: () => void;
};

type NavigationEvents = {
  addEventListener(type: "navigate", listener: (event: NavigateLockEvent) => void): void;
  removeEventListener(type: "navigate", listener: (event: NavigateLockEvent) => void): void;
};

type AppRouter = {
  replace: (href: string) => void | Promise<void>;
};

/**
 * Put the tab back on the unprefixed URL without discarding the document.
 *
 * `next.router.replace` refetches the Japanese tree in the current document.
 * `location.replace` is the fallback when that router is missing, which
 * reloads the page.
 *
 * @param win - Page that owns the router.
 * @param href - Unprefixed path, plus the query and hash it already had.
 */
function restoreExplicitJa(win: Window, href: string) {
  const router = (win as Window & { next?: { router?: AppRouter } }).next?.router;
  if (router) {
    void router.replace(href);
    return;
  }
  win.location.replace(href);
}

/**
 * Decide whether a navigation may leave an unprefixed URL.
 *
 * Unprefixed paths are explicit Japanese. A click on an anchor stores that
 * anchor's pathname in `chosenPath`, so the language switcher and other real
 * links are allowed. Back and forward (`traverse`) are allowed. Any other
 * move onto `/en` or `/ko` is reverted. `page.goto` does not fire this event,
 * so a direct load of `/en` or `/ko` stays.
 *
 * @param input.fromPath - `location.pathname` when the navigation starts.
 * @param input.destinationPath - Pathname of the destination URL.
 * @param input.navigationType - Navigation API `navigationType`.
 * @param input.chosenPath - Pathname of the anchor clicked in this document, or `""`.
 * @returns `revert` when the tab should stay on the unprefixed URL.
 * @example
 * ```ts
 * explicitJaLockAction({
 *   fromPath: "/create",
 *   destinationPath: "/ko/create",
 *   navigationType: "push",
 *   chosenPath: "",
 * });
 * ```
 */
export function explicitJaLockAction(input: {
  fromPath: string;
  destinationPath: string;
  navigationType: string;
  chosenPath: string;
}): ExplicitJaLockAction {
  // A page that is already /en or /ko is not pulled back to Japanese.
  if (localeFromPathname(input.fromPath) !== "ja") return "allow";
  // /, /create, and /e/... are the same explicit locale.
  if (localeFromPathname(input.destinationPath) === "ja") return "allow";
  // Back and forward restore a page the person already opened.
  if (input.navigationType === "traverse") return "allow";
  // The language switcher records its href on click, before this runs.
  if (input.chosenPath === input.destinationPath) return "allow";
  return "revert";
}

/**
 * Pathname of the anchor under a click.
 *
 * The history listener compares this with the navigation destination.
 * A click that is not a link leaves the previous choice unchanged when the
 * caller ignores `""`.
 *
 * @param target - `event.target`. Text nodes and buttons return `""`.
 * @param origin - `location.origin`, the base for a relative href.
 * @returns The destination pathname, or `""` when the click is not a usable link.
 * @example
 * ```ts
 * chosenPathFromClick(event.target, "https://autoki.app");
 * ```
 */
export function chosenPathFromClick(target: unknown, origin: string): string {
  if (target === null || typeof target !== "object") return "";
  const element = target as { closest?: (selector: string) => unknown };
  if (typeof element.closest !== "function") return "";
  const anchor = element.closest("a");
  if (anchor === null || typeof anchor !== "object") return "";
  const withHref = anchor as { getAttribute?: (name: string) => string | null };
  if (typeof withHref.getAttribute !== "function") return "";
  const href = withHref.getAttribute("href");
  if (!href) return "";
  try {
    return new URL(href, origin).pathname;
  } catch {
    // A broken href is not a locale choice.
    return "";
  }
}

/**
 * Keep an unprefixed URL on Japanese when history moves to `/en` or `/ko`.
 *
 * Installed once from {@link I18nProvider}. The Navigation API fires for
 * `history.pushState`, `history.replaceState`, and `location.assign`, including
 * the writes Next.js makes when its canonical URL changes. A click on an
 * anchor is recorded first (capture phase), so the language switcher still
 * navigates. When the API is missing, the listener is not installed.
 *
 * @param win - The page window. Tests pass a fake.
 * @returns Removes the listeners. A no-op when `navigation` is missing.
 * @example
 * ```ts
 * const stop = installExplicitJaLock(window);
 * ```
 */
export function installExplicitJaLock(win: Window): () => void {
  const navigation = (win as Window & { navigation?: NavigationEvents }).navigation;
  if (!navigation) return () => {};

  let chosenPath = "";
  const onClick = (event: Event) => {
    const path = chosenPathFromClick(event.target, win.location.origin);
    // A click on a button must not clear a link choice already recorded.
    if (!path) return;
    chosenPath = path;
  };
  const onNavigate = (event: NavigateLockEvent) => {
    const destination = new URL(event.destination.url);
    const action = explicitJaLockAction({
      fromPath: win.location.pathname,
      destinationPath: destination.pathname,
      navigationType: event.navigationType,
      chosenPath,
    });
    if (action !== "revert") return;
    const back = `${win.location.pathname}${win.location.search}${win.location.hash}`;
    if (event.cancelable) event.preventDefault();
    restoreExplicitJa(win, back);
  };

  win.document.addEventListener("click", onClick, true);
  navigation.addEventListener("navigate", onNavigate);
  return () => {
    win.document.removeEventListener("click", onClick, true);
    navigation.removeEventListener("navigate", onNavigate);
  };
}
