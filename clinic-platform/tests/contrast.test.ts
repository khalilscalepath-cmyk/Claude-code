import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { clientConfigSchema, getClient } from "@/config/client.config";
import { demoDental } from "@/config/clients/demo-dental";
import { contrastRatio, derivedColors, mixHex } from "@/lib/contrast";
import { openDaysSummary } from "@/lib/schedule";

describe("colour contrast", () => {
  it("matches known WCAG ratios", () => {
    assert.equal(contrastRatio("#000000", "#FFFFFF").toFixed(1), "21.0");
    assert.equal(contrastRatio("#777777", "#FFFFFF").toFixed(2), "4.48");
    assert.equal(mixHex("#000000", "#FFFFFF", 0.5), "#808080");
  });

  it("both demo themes pass AA on the light cards and the dark frame", () => {
    for (const id of ["demo-dental", "demo-medspa"]) {
      const t = getClient(id).theme;
      const { field } = derivedColors(t);
      for (const [fg, bg, label] of [
        [t.text, t.canvas, "text on page"],
        [t.text, t.card, "text on card"],
        [t.muted, t.card, "muted on card"],
        [t.muted, t.raised, "muted on chips"],
        [t.frameText, t.frame, "frame text"],
        [t.frameMuted, t.frame, "frame muted text"],
        [t.accent, t.frame, "highlight on frame"],
        [t.accentInk, t.accent, "text on highlight pills"],
      ]) {
        assert.ok(contrastRatio(fg, bg) >= 4.5, `${id}: ${label} ${fg} on ${bg}`);
      }
      assert.ok(contrastRatio(field, t.card) >= 3, `${id}: form field borders`);
    }
  });

  it("stops the build when a clinic picks unreadable colours", () => {
    const pale = clientConfigSchema.safeParse({ ...demoDental, theme: { ...demoDental.theme, muted: "#B8B4AA" } });
    assert.equal(pale.success, false);
    assert.match(JSON.stringify(pale.error?.issues), /theme\.muted on theme\.card has contrast/);

    const darkPill = clientConfigSchema.safeParse({
      ...demoDental,
      theme: { ...demoDental.theme, accent: "#2E5E3A", accentInk: "#111111" },
    });
    assert.equal(darkPill.success, false, "dark green pill with black text is unreadable");

    const greyFrame = clientConfigSchema.safeParse({ ...demoDental, theme: { ...demoDental.theme, frame: "#8A8A8A" } });
    assert.equal(greyFrame.success, false, "light text on a mid-grey frame is unreadable");
  });

  it("accepts the clinic's own photos only from the site's files", () => {
    const remote = clientConfigSchema.safeParse({
      ...demoDental,
      clinic: { ...demoDental.clinic, heroImage: { src: "https://stock.example/photo.jpg", alt: "Clinic" } },
    });
    assert.equal(remote.success, false);
    const local = clientConfigSchema.safeParse({
      ...demoDental,
      clinic: { ...demoDental.clinic, heroImage: { src: "/clients/bright-smile/hero.webp", alt: "Our treatment room" } },
    });
    assert.equal(local.success, true);
  });

  it("summarises opening days for the quick-info strip", () => {
    assert.equal(openDaysSummary(getClient("demo-dental").hours), "Mon–Sat");
    assert.equal(openDaysSummary(getClient("demo-medspa").hours), "Tue–Sun");
    const split = { ...getClient("demo-dental").hours, sat: null, sun: { open: "10:00", close: "14:00" } };
    assert.equal(openDaysSummary(split), "Mon–Fri, Sun");
  });

  it("lets demo clinics use demo photos but never a live clinic", () => {
    assert.equal(clientConfigSchema.safeParse(demoDental).success, true);
    const ownReviewLink = { ...demoDental.clinic, googleReviewUrl: "https://g.page/r/CbrightSmile/review" };
    const live = clientConfigSchema.safeParse({ ...demoDental, mode: "live", clinic: ownReviewLink });
    assert.equal(live.success, false);
    const messages = live.error?.issues.map((i) => i.message) ?? [];
    assert.ok(messages.length > 0 && messages.every((m) => /Demo photos can't be used/.test(m)));
    assert.equal(messages.length, 1 + demoDental.services.length, "hero plus every treatment photo flagged");

    const ownPhotos = clientConfigSchema.safeParse({
      ...demoDental,
      mode: "live",
      clinic: { ...ownReviewLink, heroImage: { src: "/clients/bright-smile/hero.webp", alt: "Our reception" } },
      services: demoDental.services.map((svc) => ({ ...svc, image: undefined })),
    });
    assert.equal(ownPhotos.success, true);
  });

  it("stops a live clinic going out with the demo Google review link", () => {
    const live = clientConfigSchema.safeParse({
      ...demoDental,
      mode: "live",
      clinic: { ...demoDental.clinic, heroImage: undefined },
      services: demoDental.services.map((svc) => ({ ...svc, image: undefined })),
    });
    assert.equal(live.success, false);
    assert.deepEqual(live.error?.issues.map((i) => i.path.join(".")), ["clinic.googleReviewUrl"]);
  });

  it("rejects a recall gap that isn't a sensible number of days", () => {
    const bad = clientConfigSchema.safeParse({
      ...demoDental,
      services: demoDental.services.map((svc, i) => (i === 0 ? { ...svc, recallAfterDays: 2 } : svc)),
    });
    assert.equal(bad.success, false);
  });
});
