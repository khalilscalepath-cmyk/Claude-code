import assert from "node:assert/strict";
import { dirname, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { findDesignSigns, scanDesign } from "../scripts/check-design.mjs";

describe("design guard (unslop rules)", () => {
  it("catches the signs unslop removed", () => {
    const source = [
      '<h2 className="text-2xl font-extrabold">',
      '<div className="flex gap-1.5 px-3.5">',
      '<img className="transition-all group-hover:scale-105" />',
      '<span className="animate-pulse bg-gradient-to-r" />',
      '<p className="text-sm tracking-[-0.02em]">',
      "<b>New ✨</b>",
    ].join("\n");
    const rules = findDesignSigns(source).map((h) => h.rule);
    for (const r of ["weight", "off-grid gap", "off-grid padding", "hover zoom", "transition-all", "looping motion", "gradient", "tight tracking", "emoji"]) {
      assert.ok(rules.includes(r), r);
    }
  });

  it("catches an icon given classes but no size", () => {
    assert.deepEqual(findDesignSigns('<PinIcon className="mt-1 shrink-0 text-muted" />').map((h) => h.rule), ["icon size"]);
    assert.deepEqual(findDesignSigns('<PinIcon className="mt-1 size-[18px] shrink-0 text-muted" />'), []);
    assert.deepEqual(findDesignSigns("<PinIcon />"), [], "the default size applies");
  });

  it("allows tight tracking on large headlines and deliberate lines", () => {
    assert.deepEqual(findDesignSigns('<h1 className="text-[2.5rem] tracking-[-0.02em]">'), []);
    assert.deepEqual(findDesignSigns('<h1 className="text-5xl tracking-tight">'), []);
    assert.deepEqual(findDesignSigns('<a className="py-1.5 font-medium">'), [], "6px padding inside a small control is a nudge");
    assert.deepEqual(findDesignSigns('<b className="font-bold"> {/* design-check: allow */}'), []);
  });

  it("finds nothing in the current pages", () => {
    const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
    assert.deepEqual(scanDesign(root), []);
  });
});
