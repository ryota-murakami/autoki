import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { createElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { RangeDayExcludes } from "@/components/range-day-excludes";
import { getMessages } from "@/lib/i18n/messages";

const labels = {
  group: "期間の中の日",
  hint: "外す日をタップします。もう一度タップすると戻ります。",
  count: "{total}日中{kept}日",
  exclude: "{day}を外す",
  restore: "{day}を戻す",
};

function clicks(node: ReactNode): Record<string, () => void> {
  const found: Record<string, () => void> = {};
  const walk = (current: ReactNode) => {
    if (current == null || typeof current === "boolean" || typeof current === "string" || typeof current === "number") {
      return;
    }
    if (Array.isArray(current)) {
      for (const child of current) walk(child);
      return;
    }
    if (typeof current === "object" && "props" in current) {
      const props = (
        current as ReactElement<{
          onClick?: () => void;
          children?: ReactNode;
          "data-range-day"?: string;
        }>
      ).props;
      if (props["data-range-day"] && props.onClick) found[props["data-range-day"]] = props.onClick;
      walk(props.children);
    }
  };
  walk(node);
  return found;
}

describe("range day chips", () => {
  it("shows a left-out day with a strike and the days that remain", () => {
    // Arrange
    const seen: string[] = [];
    const element = RangeDayExcludes({
      start: "2026-01-15",
      end: "2026-01-19",
      excluded: ["2026-01-17"],
      locale: "ja",
      labels,
      onToggle: (day) => seen.push(day),
    });

    // Act
    const html = renderToStaticMarkup(element);
    clicks(element)["2026-01-17"]?.();

    // Assert — 1/17 is out, and 4 of the 5 days stay
    assert.match(html, /data-range-day="2026-01-17"/);
    assert.match(html, /data-range-excluded="true"/);
    assert.match(html, /aria-pressed="false"/);
    assert.match(html, /line-through/);
    assert.match(html, /1月17日 \(土\)を戻す/);
    assert.match(html, /1\/17 \(土\)/);
    assert.match(html, /aria-pressed="true"/);
    assert.match(html, /1月15日 \(木\)を外す/);
    assert.match(html, /5日中4日/);
    assert.match(html, /外す日をタップします/);
    assert.deepEqual(seen, ["2026-01-17"]);
  });

  it("renders nothing when the range is reversed", () => {
    // Arrange / Act
    const html = renderToStaticMarkup(
      createElement(RangeDayExcludes, {
        start: "2026-01-19",
        end: "2026-01-15",
        excluded: [],
        locale: "ja",
        labels,
        onToggle: () => undefined,
      }),
    );

    // Assert
    assert.equal(html, "");
  });

  it("uses the English and Korean counts", () => {
    // Arrange / Act
    const english = renderToStaticMarkup(
      createElement(RangeDayExcludes, {
        start: "2026-01-15",
        end: "2026-01-19",
        excluded: ["2026-01-17"],
        locale: "en",
        labels: {
          group: getMessages("en").create.form.rangeExcludeGroup,
          hint: getMessages("en").create.form.rangeExcludeHint,
          count: getMessages("en").create.form.rangeExcludeCount,
          exclude: getMessages("en").create.form.rangeExclude,
          restore: getMessages("en").create.form.rangeRestore,
        },
        onToggle: () => undefined,
      }),
    );
    const korean = renderToStaticMarkup(
      createElement(RangeDayExcludes, {
        start: "2026-01-15",
        end: "2026-01-19",
        excluded: ["2026-01-17"],
        locale: "ko",
        labels: {
          group: getMessages("ko").create.form.rangeExcludeGroup,
          hint: getMessages("ko").create.form.rangeExcludeHint,
          count: getMessages("ko").create.form.rangeExcludeCount,
          exclude: getMessages("ko").create.form.rangeExclude,
          restore: getMessages("ko").create.form.rangeRestore,
        },
        onToggle: () => undefined,
      }),
    );

    // Assert
    assert.match(english, /4 of 5 days/);
    assert.match(english, /Put Jan 17 \(Sat\) back/);
    assert.match(english, /Leave out Jan 15 \(Thu\)/);
    assert.match(korean, /5일 중 4일/);
    assert.match(korean, /1월 17일 \(토\) 다시 넣기/);
    assert.match(korean, /1월 15일 \(목\) 빼기/);
    assert.equal(getMessages("ja").create.form.rangeExcludeCount, "{total}日中{kept}日");
  });
});
