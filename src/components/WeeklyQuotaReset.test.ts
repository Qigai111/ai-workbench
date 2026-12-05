import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { WeeklyQuotaReset } from "@/components/WeeklyQuotaReset";

const now = Date.parse("2026-12-05T07:00:00Z");
const nextDay = "2026-12-06T07:00:00Z";
const sampledAt = "2026-12-05T06:55:00Z";

it("shows the Beijing reset time and nudges only for fresh weekly quota at the threshold", () => {
  const render = (resetAt: string | null, remaining: number | null, sample = sampledAt) =>
    renderToStaticMarkup(createElement(WeeklyQuotaReset, { resetAt, remaining, sampledAt: sample, now }));

  const eligible = render(nextDay, 50);
  expect(eligible).toContain("15:00 重置（北京时间）");
  expect(eligible).toContain("1 天 0 小时后重置");
  expect(eligible).toContain("需要开蹬");
  expect(render("2026-12-06T07:00:01Z", 90)).not.toContain("需要开蹬");
  expect(render(nextDay, 49.9)).not.toContain("需要开蹬");
  expect(render(nextDay, null)).not.toContain("需要开蹬");
  expect(render(nextDay, 90, "2026-12-04T07:00:00Z")).not.toContain("需要开蹬");
  expect(render(nextDay, 90, "invalid")).not.toContain("需要开蹬");
  expect(render(null, 90)).toContain("重置时间未知");

  const expired = render("2026-12-05T07:00:00Z", 90);
  expect(expired).toContain("已到重置时间，等待同步");
  expect(expired).not.toContain("需要开蹬");
});
