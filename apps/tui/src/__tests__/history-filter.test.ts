import { describe, expect, it } from "vitest";
import { parseHistoryFilter } from "../state/history-filter.js";

describe("history filter parser", () => {
  it("parses structured filters and preserves tag case", () => {
    expect(
      parseHistoryFilter(
        "mode:words lang:english tag:Daily #Warmup min:70 max:110 acc:95 from:2026-06-01 to:2026-06-30 pb:true sort:wpmDesc",
      ),
    ).toEqual({
      filter: {
        mode: "words",
        language: "english",
        tags: ["Daily", "Warmup"],
        tagMatch: "all",
        minWpm: 70,
        maxWpm: 110,
        minAccuracy: 95,
        dateFrom: "2026-06-01",
        dateTo: "2026-06-30",
        pbOnly: true,
      },
      sort: "wpmDesc",
      errors: [],
    });
  });

  it("reports invalid filters", () => {
    const parsed = parseHistoryFilter(
      "mode:bad sort:fast min:nope acc:-1 from:not-a-date pb:maybe unknown:x",
    );

    expect(parsed.errors).toEqual([
      "unknown mode bad",
      "unknown sort fast",
      "invalid min nope",
      "invalid acc -1",
      "invalid from not-a-date",
      "invalid pb maybe",
      "unknown filter unknown",
    ]);
  });

  it("deduplicates bare and hash tags without lowercasing", () => {
    expect(parseHistoryFilter("Daily #Daily #daily").filter.tags).toEqual([
      "Daily",
      "daily",
    ]);
  });

  it("parses quoted tag values with whitespace", () => {
    expect(parseHistoryFilter('tag:"Space Tag" tag:"needs,escape"')).toEqual({
      filter: {
        tags: ["Space Tag", "needs,escape"],
        tagMatch: "all",
      },
      sort: undefined,
      errors: [],
    });
  });

  it("parses aliases, single quotes and escaped quoted values", () => {
    expect(
      parseHistoryFilter(
        String.raw`language:english minwpm:50 maxwpm:120 minacc:96 pb:on pb:no tag:'single quoted' tag:"escaped \"tag\""`,
      ),
    ).toEqual({
      filter: {
        language: "english",
        tags: ["single quoted", 'escaped "tag"'],
        tagMatch: "all",
        minWpm: 50,
        maxWpm: 120,
        minAccuracy: 96,
        pbOnly: false,
      },
      sort: undefined,
      errors: [],
    });
  });
});
