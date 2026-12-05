import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  chosenPathFromClick,
  explicitJaLockAction,
  installExplicitJaLock,
} from "@/lib/i18n/locale-lock";

describe("explicit Japanese URLs", () => {
  it("reverts when /create is pushed to /ko/create without a click", () => {
    // Arrange — unprefixed /create is Japanese, and nothing was clicked
    const input = {
      fromPath: "/create",
      destinationPath: "/ko/create",
      navigationType: "push",
      chosenPath: "",
    };

    // Act
    const action = explicitJaLockAction(input);

    // Assert
    assert.equal(action, "revert");
  });

  it("reverts when / is replaced with /en", () => {
    // Arrange
    const input = {
      fromPath: "/",
      destinationPath: "/en",
      navigationType: "replace",
      chosenPath: "",
    };

    // Act
    const action = explicitJaLockAction(input);

    // Assert
    assert.equal(action, "revert");
  });

  it("stays on /create when the destination is still unprefixed", () => {
    // Arrange — the edit page and /create are both explicit Japanese
    const input = {
      fromPath: "/e/abc/edit",
      destinationPath: "/create",
      navigationType: "push",
      chosenPath: "",
    };

    // Act
    const action = explicitJaLockAction(input);

    // Assert
    assert.equal(action, "allow");
  });

  it("follows a click from /create to /ko/create", () => {
    // Arrange — the 한국어 link records its pathname before navigate
    const input = {
      fromPath: "/create",
      destinationPath: "/ko/create",
      navigationType: "push",
      chosenPath: "/ko/create",
    };

    // Act
    const action = explicitJaLockAction(input);

    // Assert
    assert.equal(action, "allow");
  });

  it("does not pull /ko back to Japanese", () => {
    // Arrange — an explicit prefixed URL is a real choice, including a direct load
    const input = {
      fromPath: "/ko/create",
      destinationPath: "/ko/e/abc",
      navigationType: "push",
      chosenPath: "",
    };

    // Act
    const action = explicitJaLockAction(input);

    // Assert
    assert.equal(action, "allow");
  });

  it("allows back and forward onto /ko", () => {
    // Arrange
    const input = {
      fromPath: "/create",
      destinationPath: "/ko/create",
      navigationType: "traverse",
      chosenPath: "",
    };

    // Act
    const action = explicitJaLockAction(input);

    // Assert
    assert.equal(action, "allow");
  });

  it("reads the pathname of a clicked anchor", () => {
    // Arrange
    const target = {
      closest(selector: string) {
        assert.equal(selector, "a");
        return {
          getAttribute(name: string) {
            assert.equal(name, "href");
            return "/ko/create?internal=1";
          },
        };
      },
    };

    // Act
    const path = chosenPathFromClick(target, "https://autoki.app");

    // Assert
    assert.equal(path, "/ko/create");
  });

  it("reads a same-origin absolute href", () => {
    // Arrange
    const target = {
      closest() {
        return { getAttribute: () => "https://autoki.app/en/create" };
      },
    };

    // Act
    const path = chosenPathFromClick(target, "https://autoki.app");

    // Assert
    assert.equal(path, "/en/create");
  });

  it("ignores clicks that are not a usable link", () => {
    // Arrange — null, a text node, a button, a non-element, an anchor with no href
    const text = { nodeType: 3 };
    const button = { closest: () => null };
    const broken = { closest: () => 1 };
    const noGetter = { closest: () => ({}) };
    const noHref = { closest: () => ({ getAttribute: () => null }) };
    const badHref = { closest: () => ({ getAttribute: () => "http://[" }) };

    // Act / Assert
    assert.equal(chosenPathFromClick(null, "https://autoki.app"), "");
    assert.equal(chosenPathFromClick("x", "https://autoki.app"), "");
    assert.equal(chosenPathFromClick(text, "https://autoki.app"), "");
    assert.equal(chosenPathFromClick(button, "https://autoki.app"), "");
    assert.equal(chosenPathFromClick(broken, "https://autoki.app"), "");
    assert.equal(chosenPathFromClick(noGetter, "https://autoki.app"), "");
    assert.equal(chosenPathFromClick(noHref, "https://autoki.app"), "");
    assert.equal(chosenPathFromClick(badHref, "https://autoki.app"), "");
  });
});

describe("history listener", () => {
  function createHost(
    pathname: string,
    search = "",
    hash = "",
    routerReplace?: (href: string) => void,
  ) {
    const clicks: Array<(event: Event) => void> = [];
    const navigations: Array<
      (event: {
        destination: { url: string };
        navigationType: string;
        cancelable: boolean;
        preventDefault: () => void;
      }) => void
    > = [];
    const replaced: string[] = [];
    let prevented = 0;
    const host = {
      location: {
        pathname,
        search,
        hash,
        origin: "https://autoki.app",
        replace(url: string) {
          replaced.push(url);
        },
      },
      document: {
        addEventListener(_type: string, listener: (event: Event) => void) {
          clicks.push(listener);
        },
        removeEventListener(_type: string, listener: (event: Event) => void) {
          const index = clicks.indexOf(listener);
          if (index >= 0) clicks.splice(index, 1);
        },
      },
      next: routerReplace ? { router: { replace: routerReplace } } : undefined,
      navigation: {
        addEventListener(
          _type: string,
          listener: (event: {
            destination: { url: string };
            navigationType: string;
            cancelable: boolean;
            preventDefault: () => void;
          }) => void,
        ) {
          navigations.push(listener);
        },
        removeEventListener(
          _type: string,
          listener: (event: {
            destination: { url: string };
            navigationType: string;
            cancelable: boolean;
            preventDefault: () => void;
          }) => void,
        ) {
          const index = navigations.indexOf(listener);
          if (index >= 0) navigations.splice(index, 1);
        },
      },
    };
    return {
      host,
      clicks,
      navigations,
      replaced,
      prevented: () => prevented,
      prevent() {
        prevented += 1;
      },
    };
  }

  it("puts /create?internal=1 back when history is pushed to /ko/create", () => {
    // Arrange
    const bag = createHost("/create", "?internal=1", "#title");
    installExplicitJaLock(bag.host as unknown as Window);

    // Act — the same history write Next.js follows into a Korean URL
    bag.navigations[0]?.({
      destination: { url: "https://autoki.app/ko/create?internal=1" },
      navigationType: "push",
      cancelable: true,
      preventDefault: bag.prevent,
    });

    // Assert
    assert.equal(bag.prevented(), 1);
    assert.deepEqual(bag.replaced, ["/create?internal=1#title"]);
  });

  it("restores /create through the app router without a reload", () => {
    // Arrange — the page router refetches the Japanese tree in this document
    const restored: string[] = [];
    const bag = createHost("/create", "?internal=1", "", (href) => {
      restored.push(href);
    });
    installExplicitJaLock(bag.host as unknown as Window);

    // Act
    bag.navigations[0]?.({
      destination: { url: "https://autoki.app/ko/create?internal=1" },
      navigationType: "push",
      cancelable: true,
      preventDefault: bag.prevent,
    });

    // Assert
    assert.equal(bag.prevented(), 1);
    assert.deepEqual(restored, ["/create?internal=1"]);
    assert.deepEqual(bag.replaced, []);
  });

  it("still replaces when the navigation cannot be cancelled", () => {
    // Arrange
    const bag = createHost("/create");
    installExplicitJaLock(bag.host as unknown as Window);

    // Act
    bag.navigations[0]?.({
      destination: { url: "https://autoki.app/en/create" },
      navigationType: "push",
      cancelable: false,
      preventDefault: bag.prevent,
    });

    // Assert
    assert.equal(bag.prevented(), 0);
    assert.deepEqual(bag.replaced, ["/create"]);
  });

  it("follows the 한국어 link and ignores a click that is not a link", () => {
    // Arrange
    const bag = createHost("/create", "?internal=1");
    installExplicitJaLock(bag.host as unknown as Window);
    const link = {
      closest() {
        return { getAttribute: () => "/ko/create?internal=1" };
      },
    };

    // Act — a button click must not count, then the language switcher does
    bag.clicks[0]?.({ target: null } as Event);
    bag.navigations[0]?.({
      destination: { url: "https://autoki.app/ko/create?internal=1" },
      navigationType: "push",
      cancelable: true,
      preventDefault: bag.prevent,
    });
    const revertedFirst = bag.replaced.length;
    bag.clicks[0]?.({ target: link } as unknown as Event);
    bag.navigations[0]?.({
      destination: { url: "https://autoki.app/ko/create?internal=1" },
      navigationType: "push",
      cancelable: true,
      preventDefault: bag.prevent,
    });

    // Assert — only the click-less push is reverted
    assert.equal(revertedFirst, 1);
    assert.deepEqual(bag.replaced, ["/create?internal=1"]);
  });

  it("leaves a navigation that starts on /ko", () => {
    // Arrange
    const bag = createHost("/ko/create");
    installExplicitJaLock(bag.host as unknown as Window);

    // Act
    bag.navigations[0]?.({
      destination: { url: "https://autoki.app/ko/e/abc" },
      navigationType: "push",
      cancelable: true,
      preventDefault: bag.prevent,
    });

    // Assert
    assert.equal(bag.prevented(), 0);
    assert.deepEqual(bag.replaced, []);
  });

  it("stops listening after cleanup", () => {
    // Arrange
    const bag = createHost("/create");
    const stop = installExplicitJaLock(bag.host as unknown as Window);

    // Act
    stop();
    assert.equal(bag.navigations.length, 0);
    assert.equal(bag.clicks.length, 0);

    // Assert — the removed listener is the one that would have reverted
    assert.deepEqual(bag.replaced, []);
  });

  it("does nothing when the Navigation API is missing", () => {
    // Arrange
    const bag = createHost("/");
    const host = { ...bag.host, navigation: undefined };

    // Act
    const stop = installExplicitJaLock(host as unknown as Window);
    stop();

    // Assert
    assert.equal(bag.clicks.length, 0);
    assert.deepEqual(bag.replaced, []);
  });
});
