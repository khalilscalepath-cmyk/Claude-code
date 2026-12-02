import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { clientConfigSchema, getClient } from "@/config/client.config";
import { demoDental } from "@/config/clients/demo-dental";
import { contrastRatio, derivedColors, mixHex } from "@/lib/contrast";

describe("colour contrast", () => {
  it("matches known WCAG ratios", () => {
    assert.equal(contrastRatio("#000000", "#FFFFFF").toFixed(1), "21.0");
    assert.equal(contrastRatio("#777777", "#FFFFFF").toFixed(2), "4.48");
    assert.equal(mixHex("#000000", "#FFFFFF", 0.5), "#808080");
  });

  it("both demo themes pass AA for every text colour and surface", () => {
    for (const id of ["demo-dental", "demo-medspa"]) {
      const t = getClient(id).theme;
      for (const [fg, bg] of [
        [t.text, t.background],
        [t.text, t.card],
        [t.muted, t.card],
        [t.muted, t.raised],
        [t.accent, t.card],
        [t.accentInk, t.accent],
        [t.muted, derivedColors(t).glow],
      ]) {
        assert.ok(contrastRatio(fg, bg) >= 4.5, `${id}: ${fg} on ${bg}`);
      }
      assert.ok(contrastRatio(derivedColors(t).field, t.card) >= 3, `${id}: field borders`);
    }
  });

  it("stops the build when a clinic picks unreadable colours", () => {
    const dimText = clientConfigSchema.safeParse({ ...demoDental, theme: { ...demoDental.theme, muted: "#3A3A40" } });
    assert.equal(dimText.success, false);
    assert.match(JSON.stringify(dimText.error?.issues), /theme\.muted on theme\.card has contrast/);

    const badButton = clientConfigSchema.safeParse({
      ...demoDental,
      theme: { ...demoDental.theme, accent: "#2E7D32", accentInk: "#111111" },
    });
    assert.equal(badButton.success, false, "dark green button with black text is unreadable");
  });

  it("only accepts the clinic's own hero photo from the site's files", () => {
    const remote = clientConfigSchema.safeParse({
      ...demoDental,
      clinic: { ...demoDental.clinic, heroImage: { src: "https://stock.example/photo.jpg", alt: "Clinic" } },
    });
    assert.equal(remote.success, false);
    const local = clientConfigSchema.safeParse({
      ...demoDental,
      clinic: { ...demoDental.clinic, heroImage: { src: "/clients/bright-smile/hero.jpg", alt: "Our treatment room" } },
    });
    assert.equal(local.success, true);
  });
});
