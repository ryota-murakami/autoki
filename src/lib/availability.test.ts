import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  answersForStorage,
  readDisplayName,
  countAnsweredSlots,
  summarizeAnswerGrid,
  cycleAnswerState,
  eventAllowsMaybe,
  filterAnswersToEvent,
  markUntouchedAsUnanswered,
  maybeAnswerRejected,
  normalizeSubmitAnswers,
  parseAvailabilitySlots,
  presentAnswers,
  scoreAnswer,
  serializeAvailabilitySlots,
} from "./availability";

describe("display names", () => {
  it("stores a trimmed name and rejects an empty or 81-character name", () => {
    // Arrange / Act
    const stored = readDisplayName("  田中\n ");
    const empty = readDisplayName("   ");
    const long = readDisplayName("あ".repeat(81));
    const missing = readDisplayName(undefined);

    // Assert
    assert.deepEqual(stored, { ok: true, name: "田中" });
    assert.deepEqual(empty, { ok: false, error: "name_required" });
    assert.deepEqual(long, { ok: false, error: "name_too_long" });
    assert.deepEqual(missing, { ok: false, error: "name_required" });
  });
});

describe("parseAvailabilitySlots", () => {
  it("treats a legacy string array as yes so existing Turso answers keep ranking 1", () => {
    // Arrange
    const raw = JSON.stringify(["2026-10-19T09", "2026-10-19T10"]);

    // Act
    const answers = parseAvailabilitySlots(raw);

    // Assert
    assert.deepEqual(answers, {
      "2026-10-19T09": "yes",
      "2026-10-19T10": "yes",
    });
    assert.equal(scoreAnswer(answers, "2026-10-19T09"), 1);
    assert.equal(scoreAnswer(answers, "2026-10-19T09:00"), 1);
    assert.equal(scoreAnswer(answers, "2026-10-19T09:30"), 0);
    assert.equal(scoreAnswer(answers, "not-a-slot"), 0);
    assert.equal(scoreAnswer({ "2026-10-19T09:00": "yes" }, "2026-10-19T09"), 1);
  });

  it("keeps yes, maybe, no, and unanswered, and drops a value that is not a mark", () => {
    // Arrange
    const raw = JSON.stringify({
      "2026-10-19T09:00": "yes",
      "2026-10-19T09:30": "maybe",
      "2026-10-19T10:00": "no",
      "2026-10-19T10:30": "unanswered",
      "2026-10-19T11:00": "later",
    });

    // Act
    const answers = parseAvailabilitySlots(raw);

    // Assert — explicit 不可 stays 不可 and still weighs 0; 未回答 is not deleted
    assert.deepEqual(answers, {
      "2026-10-19T09:00": "yes",
      "2026-10-19T09:30": "maybe",
      "2026-10-19T10:00": "no",
      "2026-10-19T10:30": "unanswered",
    });
    assert.equal(scoreAnswer(answers, "2026-10-19T09:30"), 0.5);
    assert.equal(scoreAnswer(answers, "2026-10-19T10:00"), 0);
    assert.equal(scoreAnswer(answers, "2026-10-19T10:30"), 0);
    assert.equal(scoreAnswer(answers, "2026-10-19T11:00"), 0);
  });

  it("returns an empty map for corrupt JSON so results never throw", () => {
    // Arrange / Act / Assert
    assert.deepEqual(parseAvailabilitySlots("not-json"), {});
    assert.deepEqual(parseAvailabilitySlots("null"), {});
  });
});

describe("serializeAvailabilitySlots", () => {
  it("omits empty keys so a later parse does not invent yes answers", () => {
    // Arrange
    const answers = {
      "2026-10-19T09:00": "maybe" as const,
    };

    // Act
    const raw = serializeAvailabilitySlots(answers);

    // Assert
    assert.equal(raw, '{"2026-10-19T09:00":"maybe"}');
  });

  it("writes no and unanswered so a reload does not turn grey cells into 不可", () => {
    // Arrange
    const answers = {
      "2026-10-19T09:00": "yes" as const,
      "2026-10-19T10:00": "no" as const,
      "2026-10-19T11:00": "unanswered" as const,
    };

    // Act
    const raw = serializeAvailabilitySlots(answers);

    // Assert
    assert.deepEqual(parseAvailabilitySlots(raw), answers);
  });
});

describe("normalizeSubmitAnswers", () => {
  it("accepts a legacy slots array from older clients as yes-only", () => {
    // Arrange
    const body = { slots: ["2026-10-19T09"] };

    // Act
    const answers = normalizeSubmitAnswers(body);

    // Assert
    assert.deepEqual(answers, { "2026-10-19T09": "yes" });
  });
});

describe("cycleAnswerState", () => {
  it("opens a grey cell on yes, then maybe, no, and back to yes", () => {
    // Arrange / Act / Assert — 未回答 is only the start, not a later stop
    assert.equal(cycleAnswerState(undefined), "yes");
    assert.equal(cycleAnswerState("unanswered"), "yes");
    assert.equal(cycleAnswerState("yes"), "maybe");
    assert.equal(cycleAnswerState("maybe"), "no");
    assert.equal(cycleAnswerState("no"), "yes");
  });

  it("skips maybe when the organizer turned it off", () => {
    // Arrange / Act / Assert — 未回答 → 行ける → 不可, and a leftover たぶん opens on 行ける
    assert.equal(cycleAnswerState(undefined, { allowMaybe: false }), "yes");
    assert.equal(cycleAnswerState("unanswered", { allowMaybe: false }), "yes");
    assert.equal(cycleAnswerState("yes", { allowMaybe: false }), "no");
    assert.equal(cycleAnswerState("no", { allowMaybe: false }), "yes");
    assert.equal(cycleAnswerState("maybe", { allowMaybe: false }), "yes");
  });
});

describe("maybe switch", () => {
  it("rejects a new maybe only when the switch is off", () => {
    // Arrange
    const maybe = { "2026-11-02T10:00": "maybe" as const };
    const yes = { "2026-11-02T10:00": "yes" as const };

    // Act / Assert
    assert.equal(maybeAnswerRejected(maybe, false), true);
    assert.equal(maybeAnswerRejected(yes, false), false);
    assert.equal(maybeAnswerRejected(maybe, true), false);
    assert.equal(eventAllowsMaybe(null, "range"), true);
    assert.equal(eventAllowsMaybe(0, "fixed"), true);
  });

  it("turns a saved maybe into unanswered so it cannot be selected again", () => {
    // Arrange
    const saved = {
      "2026-11-02T10:00": "maybe" as const,
      "2026-11-02T10:30": "yes" as const,
    };

    // Act
    const shown = presentAnswers(saved, false);

    // Assert — 行ける stays, たぶん becomes 未回答
    assert.deepEqual(shown, {
      "2026-11-02T10:00": "unanswered",
      "2026-11-02T10:30": "yes",
    });
    assert.equal(presentAnswers(saved, true)["2026-11-02T10:00"], "maybe");
  });
});

describe("countAnsweredSlots", () => {
  it("counts yes and maybe so a maybe-only form can still submit", () => {
    // Arrange
    const answers = {
      a: "yes" as const,
      b: "maybe" as const,
    };

    // Act / Assert
    assert.equal(countAnsweredSlots(answers), 2);
  });

  it("ignores unanswered and no so a fully grey grid cannot submit", () => {
    // Arrange
    const answers = {
      a: "unanswered" as const,
      b: "no" as const,
      c: "maybe" as const,
    };

    // Act / Assert
    assert.equal(countAnsweredSlots(answers), 1);
    assert.equal(countAnsweredSlots({ a: "unanswered", b: "no" }), 0);
  });
});

describe("summarizeAnswerGrid", () => {
  it("counts 不可 and grey cells so the four states add up to the grid", () => {
    // Arrange
    const keys = ["a", "b", "c", "d"];
    const answers = { a: "yes" as const, b: "maybe" as const, c: "no" as const };

    // Act
    const tally = summarizeAnswerGrid(keys, answers);

    // Assert — 不可 is an answer, and the missing key is unanswered
    assert.deepEqual(tally, { yes: 1, maybe: 1, no: 1, unanswered: 1, answered: 3 });
    assert.equal(tally.yes + tally.maybe + tally.no + tally.unanswered, keys.length);
  });
});

describe("markUntouchedAsUnanswered", () => {
  it("fills grey cells and leaves a hydrated 不可 in place", () => {
    // Arrange
    const answers = {
      "2026-10-19T09:00": "yes" as const,
      "2026-10-19T10:00": "no" as const,
    };

    // Act
    const next = markUntouchedAsUnanswered(answers, [
      "2026-10-19T09:00",
      "2026-10-19T10:00",
      "2026-10-19T11:00",
    ]);

    // Assert
    assert.deepEqual(next, {
      "2026-10-19T09:00": "yes",
      "2026-10-19T10:00": "no",
      "2026-10-19T11:00": "unanswered",
    });
  });
});

describe("answersForStorage", () => {
  it("stores untouched slots as unanswered when the grey-start grid submits", () => {
    // Arrange
    const submitted = { "2026-10-19T09:00": "yes" as const };

    // Act
    const stored = answersForStorage(
      submitted,
      ["2026-10-19T09:00", "2026-10-19T10:00"],
      3,
    );

    // Assert
    assert.deepEqual(stored, {
      "2026-10-19T09:00": "yes",
      "2026-10-19T10:00": "unanswered",
    });
  });

  it("leaves a legacy client's omissions absent so a missing key still means 不可", () => {
    // Arrange
    const submitted = { "2026-10-19T09:00": "yes" as const };

    // Act
    const stored = answersForStorage(submitted, [
      "2026-10-19T09:00",
      "2026-10-19T10:00",
    ]);

    // Assert
    assert.deepEqual(stored, { "2026-10-19T09:00": "yes" });
  });

  it("keeps an explicit no when the rest of the grid is still unanswered", () => {
    // Arrange
    const submitted = {
      "2026-10-19T09:00": "no" as const,
      "2026-10-19T10:00": "yes" as const,
    };

    // Act
    const stored = answersForStorage(
      submitted,
      ["2026-10-19T09:00", "2026-10-19T10:00", "2026-10-19T11:00"],
      3,
    );

    // Assert
    assert.deepEqual(stored, {
      "2026-10-19T09:00": "no",
      "2026-10-19T10:00": "yes",
      "2026-10-19T11:00": "unanswered",
    });
  });
});

describe("filterAnswersToEvent", () => {
  it("drops keys that are not on the event so stale localStorage cannot invent slots", () => {
    // Arrange
    const answers = {
      "2026-10-19T09:00": "yes" as const,
      "2026-10-99T09:00": "maybe" as const,
    };

    // Act
    const filtered = filterAnswersToEvent(
      answers,
      new Set(["2026-10-19T09:00"]),
    );

    // Assert
    assert.deepEqual(filtered, { "2026-10-19T09:00": "yes" });
  });

  it("keeps no and unanswered on keys that are still on the event", () => {
    // Arrange
    const answers = {
      "2026-10-19T09:00": "no" as const,
      "2026-10-19T10:00": "unanswered" as const,
      "2026-10-99T09:00": "unanswered" as const,
    };

    // Act
    const filtered = filterAnswersToEvent(
      answers,
      new Set(["2026-10-19T09:00", "2026-10-19T10:00"]),
    );

    // Assert
    assert.deepEqual(filtered, {
      "2026-10-19T09:00": "no",
      "2026-10-19T10:00": "unanswered",
    });
  });
});
