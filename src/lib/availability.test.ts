import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  countAnsweredSlots,
  cycleAnswerState,
  filterAnswersToEvent,
  normalizeSubmitAnswers,
  parseAvailabilitySlots,
  scoreAnswer,
  serializeAvailabilitySlots,
} from "./availability";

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
  });

  it("reads maybe from the v2 object map without dropping yes keys", () => {
    // Arrange
    const raw = JSON.stringify({
      "2026-10-19T09:00": "yes",
      "2026-10-19T09:30": "maybe",
      "2026-10-19T10:00": "no",
    });

    // Act
    const answers = parseAvailabilitySlots(raw);

    // Assert
    assert.deepEqual(answers, {
      "2026-10-19T09:00": "yes",
      "2026-10-19T09:30": "maybe",
    });
    assert.equal(scoreAnswer(answers, "2026-10-19T09:30"), 0.5);
    assert.equal(scoreAnswer(answers, "2026-10-19T10:00"), 0);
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
  it("cycles empty → yes → maybe → empty so one tap reaches たぶん", () => {
    // Arrange / Act / Assert
    assert.equal(cycleAnswerState(undefined), "yes");
    assert.equal(cycleAnswerState("yes"), "maybe");
    assert.equal(cycleAnswerState("maybe"), undefined);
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
});
