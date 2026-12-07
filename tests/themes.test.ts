import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { INDUSTRY_IDS, PUBLIC_THEME_OPTIONS, PUBLIC_THEME_IDS, getIndustryOptions, getIndustryTheme, getPublicThemeOptions, getThemeBackgroundStyle, getThemeVariables, isIndustryId } from "../src/lib/themes.ts";
import { industryIdSchema } from "../src/lib/validation/profile.ts";

test("industry IDs and option order remain stable", () => {
  assert.deepEqual(getIndustryOptions().map((option) => option.value), [...INDUSTRY_IDS]);
  assert.equal(new Set(getIndustryOptions().map((option) => option.label)).size, INDUSTRY_IDS.length);
  assert.equal(isIndustryId("barbershop"), true);
  assert.equal(isIndustryId("not-an-industry"), false);
});

test("every industry maps to its own verified standalone background asset", () => {
  for (const id of INDUSTRY_IDS) {
    const theme = getIndustryTheme(id);
    assert.equal(theme.id, id);
    const fallback = theme.fallbackBackgroundImage ?? theme.backgroundImage;
    assert.equal(existsSync(resolve(process.cwd(), "public", fallback.slice(1))), true);
  }
});

test("the seven public themes use the requested stable IDs and paths", () => {
  assert.deepEqual([...PUBLIC_THEME_IDS], ["default", "barbershop", "photographer", "student", "freelancer", "makeup-artist", "fitness-coach"]);
  assert.deepEqual(getPublicThemeOptions().map((option) => option.label), PUBLIC_THEME_OPTIONS.map((option) => option.label));
  assert.deepEqual(PUBLIC_THEME_OPTIONS.map((option) => getIndustryTheme(option.value).backgroundImage), [
    "/images/default.png",
    "/images/barbershop.png",
    "/images/photographer.png",
    "/images/student.png",
    "/images/freelancer.png",
    "/images/makeupartist.png",
    "/images/fitnesscoach.png",
  ]);

  for (const preset of PUBLIC_THEME_OPTIONS) {
    assert.equal(isIndustryId(preset.value), true);
    assert.equal(industryIdSchema.parse(preset.value), preset.value);
    const variables = getThemeVariables(preset.value);
    assert.ok(variables["--theme-accent"]);
    assert.match(variables["--theme-background"], /^#/);
    assert.equal(existsSync(resolve(process.cwd(), "public", getIndustryTheme(preset.value).fallbackBackgroundImage!.slice(1))), true);
  }
});

test("background fallback remains in the shared layer when an asset is missing", () => {
  const theme = { ...getIndustryTheme("other"), backgroundImage: "/themes/missing/background.webp" };
  const style = getThemeBackgroundStyle(theme);

  assert.match(style.backgroundImage, /url\("\/themes\/missing\/background\.webp"\)/);
  assert.match(style.backgroundImage, /linear-gradient/);
  assert.equal(style.backgroundSize, "cover");
  assert.equal(style.backgroundPosition, "center");
});
