import { expect, it } from "vitest";
import { SUB2API_MONEY_SCALE } from "@/lib/sub2api";
import { formatUsageCost, formatUsageCount } from "@/lib/usage-format";

it("switches counts to Chinese units with at most one decimal", () => {
  expect([0, 9_999, 10_000, 152_345, 99_999_999, 230_000_000].map(formatUsageCount))
    .toEqual(["0", "9,999", "1万", "15.2万", "1亿", "2.3亿"]);
});

it("keeps zero distinct from small charges and credits while rounding larger amounts", () => {
  expect([0, 1, -1, 1_000_000, 123_456_789, -123_456_789, 23_400 * SUB2API_MONEY_SCALE].map(formatUsageCost))
    .toEqual(["0.00", "< 0.01", "> -0.01", "0.01", "1.23", "-1.23", "2.3万"]);
});
