import { readFileSync } from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { requireInternalRoutes } from "@/lib/internal";
import { smsInfo } from "@/lib/sms";
import { SAMPLE_CLINIC, SAMPLE_SERVICES } from "@/sample/clinic";
import { SAMPLE_DAYS } from "@/sample/slots";
import { ActionBar } from "@/ui/ActionBar";
import { Button, ButtonLink } from "@/ui/Button";
import { ChoiceList } from "@/ui/ChoiceList";
import { CONTRAST_RULES, contrastRatio, parseColorTokens } from "@/ui/contrast";
import { Notice } from "@/ui/Notice";
import { Sheet } from "@/ui/Sheet";
import { SlotPicker } from "@/ui/SlotPicker";
import { Stat, StatGrid } from "@/ui/Stat";
import { Steps } from "@/ui/Steps";
import { Tag } from "@/ui/Tag";
import { TextField } from "@/ui/TextField";

export const metadata: Metadata = { title: "Kit" };
export const dynamic = "force-dynamic";

const SECTIONS = [
  ["colour", "Colour"],
  ["type", "Type"],
  ["space", "Space"],
  ["actions", "Actions"],
  ["inputs", "Inputs"],
  ["choices", "Choices"],
  ["times", "Times"],
  ["progress", "Progress"],
  ["notices", "Notices"],
  ["status", "Status & figures"],
  ["sheet", "Sheet"],
  ["patterns", "Patterns"],
  ["left-out", "Left out"],
] as const;

const SWATCHES: { token: string; role: string }[] = [
  { token: "canvas", role: "Page background" },
  { token: "surface", role: "Cards, inputs" },
  { token: "raised", role: "Sheets, hover" },
  { token: "line", role: "Hairlines (decorative)" },
  { token: "line-strong", role: "Control outlines" },
  { token: "ink", role: "Main text" },
  { token: "ink-muted", role: "Secondary text" },
  { token: "ink-subtle", role: "Meta text" },
  { token: "accent", role: "Primary action, focus" },
  { token: "accent-soft", role: "Selected option" },
  { token: "positive", role: "Done, confirmed" },
  { token: "caution", role: "Needs attention" },
  { token: "critical", role: "Error, unhappy" },
];

const CONFIRMATION_SMS = `${SAMPLE_CLINIC.shortName}: You're booked for a cleaning on Thu, Mar 12 at 9:30 AM. Change or add to calendar: https://cedarrow.example/a/7Kq2`;

function Section({
  id,
  kicker,
  title,
  intro,
  children,
}: {
  id: string;
  kicker: string;
  title: string;
  intro?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="scroll-mt-8 border-b border-line py-14 md:py-20"
    >
      <p className="text-sm font-semibold text-accent">{kicker}</p>
      <h2
        id={`${id}-title`}
        className="mt-3 max-w-[24ch] font-display text-3xl text-ink md:text-4xl"
      >
        {title}
      </h2>
      {intro ? <p className="mt-4 max-w-reading text-lg text-ink-muted">{intro}</p> : null}
      <div className="mt-10">{children}</div>
    </section>
  );
}

function PhoneFrame({ label, children }: { label: string; children: ReactNode }) {
  return (
    <figure className="flex w-full max-w-phone flex-col gap-3">
      <div className="overflow-hidden rounded-lg border border-line bg-canvas">{children}</div>
      <figcaption className="text-sm text-ink-subtle">{label}</figcaption>
    </figure>
  );
}

function PatientHeader() {
  return (
    <header className="flex items-center justify-between gap-4 border-b border-line px-5 py-4">
      <span className="font-display text-xl text-ink">{SAMPLE_CLINIC.shortName}</span>
      <a
        href={`tel:${SAMPLE_CLINIC.phone}`}
        className="flex min-h-11 items-center text-sm text-ink-muted underline decoration-line-strong underline-offset-4"
      >
        Call {SAMPLE_CLINIC.phoneDisplay}
      </a>
    </header>
  );
}

export default function KitPage() {
  requireInternalRoutes();
  const tokens = parseColorTokens(
    readFileSync(path.join(process.cwd(), "src/ui/tokens.css"), "utf8"),
  );
  const ratio = (fg: string, bg = "canvas") => {
    const a = tokens[fg];
    const b = tokens[bg];
    return a && b ? contrastRatio(a, b) : null;
  };
  const failing = CONTRAST_RULES.filter((r) => (ratio(r.fg, r.bg) ?? 0) < r.min);
  const sms = smsInfo(CONFIRMATION_SMS);

  return (
    <div className="mx-auto max-w-page px-5 md:px-10">
      <header className="border-b border-line pt-14 pb-14 md:pt-24 md:pb-20">
        <p className="text-sm text-ink-muted">Internal · Design kit</p>
        <h1 className="mt-4 max-w-[16ch] font-display text-5xl text-ink">
          The parts every screen is built from
        </h1>
        <p className="mt-6 max-w-reading text-lg text-ink-muted">
          Calm, plain and quick on a phone. If a screen needs something that isn’t here, it gets
          added here first — with all of its states — and checked at four screen sizes.
        </p>
      </header>

      <div className="md:grid md:grid-cols-[11rem_minmax(0,1fr)] md:gap-12 lg:gap-20">
        <nav aria-label="Kit sections" className="hidden md:block">
          <ol className="sticky top-0 flex flex-col py-14 text-sm">
            {SECTIONS.map(([id, label]) => (
              <li key={id}>
                <a
                  href={`#${id}`}
                  className="flex min-h-11 items-center text-ink-muted hover:text-ink"
                >
                  {label}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <main className="min-w-0">
          <Section
            id="colour"
            kicker="Colour"
            title="Warm dark surfaces, bone text, one clay accent"
            intro="The accent marks the one thing to do next — and focus. It never decorates. Ratios are measured live from tokens.css against the page background."
          >
            <ul className="grid grid-cols-1 gap-px overflow-hidden rounded-md border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
              {SWATCHES.map((s) => {
                const r = ratio(s.token);
                return (
                  <li key={s.token} className="flex items-center gap-4 bg-canvas p-4">
                    <span
                      aria-hidden
                      className="size-12 shrink-0 rounded-sm border border-line"
                      style={{ backgroundColor: `var(--color-${s.token})` }}
                    />
                    <span className="flex min-w-0 flex-col">
                      <span className="text-base font-semibold text-ink">{s.token}</span>
                      <span className="text-sm text-ink-muted">{s.role}</span>
                      <span className="tabular text-xs text-ink-subtle">
                        {r ? `${r.toFixed(2)}:1 on canvas` : "—"}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
            <div className="mt-6">
              {failing.length === 0 ? (
                <Notice tone="positive" title={`All ${CONTRAST_RULES.length} contrast rules pass`}>
                  Text is at least 4.5:1 on every surface; control outlines and focus are at least
                  3:1.
                </Notice>
              ) : (
                <Notice tone="critical" title={`${failing.length} contrast rules fail`}>
                  {failing.map((f) => `${f.fg} on ${f.bg}`).join(", ")}
                </Notice>
              )}
            </div>
          </Section>

          <Section
            id="type"
            kicker="Type"
            title="A serif for titles, a legible sans for everything else"
            intro="Newsreader sets the tone in headings and figures. Atkinson Hyperlegible Next — drawn for low-vision readers — carries every word a patient has to act on. Patient body text is 18px."
          >
            <div className="flex flex-col divide-y divide-line border-y border-line">
              {[
                [
                  "Display · 5xl",
                  <p key="d" className="font-display text-5xl">
                    Thursday, 9:30&nbsp;AM
                  </p>,
                ],
                [
                  "Page title · 4xl",
                  <p key="h1" className="font-display text-4xl">
                    When suits you?
                  </p>,
                ],
                [
                  "Section · 3xl",
                  <p key="h2" className="font-display text-3xl">
                    Your appointment
                  </p>,
                ],
                [
                  "Subhead · xl sans",
                  <p key="h3" className="text-xl font-semibold">
                    What to bring
                  </p>,
                ],
                [
                  "Patient body · lg",
                  <p key="b" className="max-w-reading text-lg">
                    Arrive ten minutes early so we can take a quick photo of your insurance card.
                  </p>,
                ],
                [
                  "Staff body · base",
                  <p key="s" className="max-w-reading text-base">
                    Missed call at 10:42 PM. We texted back automatically; no reply yet.
                  </p>,
                ],
                [
                  "Meta · sm",
                  <p key="m" className="text-sm text-ink-muted">
                    Sent 12 minutes ago
                  </p>,
                ],
              ].map(([label, sample]) => (
                <div
                  key={String(label)}
                  className="grid gap-2 py-5 md:grid-cols-[10rem_1fr] md:items-baseline md:gap-8"
                >
                  <span className="text-sm text-ink-subtle">{label}</span>
                  {sample}
                </div>
              ))}
            </div>
          </Section>

          <Section
            id="space"
            kicker="Space"
            title="A 4-point grid, used generously"
            intro="Room between groups does the work that borders and boxes would otherwise do. Anything a thumb taps is at least 44px tall."
          >
            <ul className="flex flex-col gap-3">
              {[
                [1, "w-1"],
                [2, "w-2"],
                [3, "w-3"],
                [4, "w-4"],
                [6, "w-6"],
                [8, "w-8"],
                [12, "w-12"],
                [16, "w-16"],
                [24, "w-24"],
              ].map(([step, w]) => (
                <li key={String(step)} className="flex items-center gap-4">
                  <span className="tabular w-16 text-sm text-ink-muted">{Number(step) * 4}px</span>
                  <span className={`h-3 rounded-sm bg-accent-soft ${w}`} />
                </li>
              ))}
            </ul>
          </Section>

          <Section
            id="actions"
            kicker="Actions"
            title="One primary action per screen"
            intro="The primary button says exactly what happens (“Book Thursday 9:30”), not “Submit”. Everything else is secondary or a quiet link."
          >
            <div className="flex flex-col gap-8">
              <div className="flex flex-wrap items-center gap-3">
                <Button size="lg">Book Thursday 9:30</Button>
                <Button variant="secondary" size="lg">
                  See other times
                </Button>
                <Button variant="quiet">Cancel</Button>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Button busy busyLabel="Booking…">
                  Book
                </Button>
                <Button disabled>Choose a time first</Button>
                <ButtonLink href="#actions" variant="secondary">
                  A link that looks like a button
                </ButtonLink>
              </div>
              <div className="max-w-phone">
                <Button size="lg" block>
                  Full width on phones
                </Button>
              </div>
            </div>
          </Section>

          <Section
            id="inputs"
            kicker="Inputs"
            title="Labels above, big targets, no placeholder-as-label"
            intro="18px text so phones never zoom. The right keyboard and autofill for every field. Mark the optional fields, not the required ones."
          >
            <form className="flex max-w-reading flex-col gap-6" action="#inputs">
              <TextField id="kit-first" label="First name" autoComplete="given-name" name="first" />
              <TextField
                id="kit-phone"
                label="Mobile number"
                hint="We’ll text your confirmation here. Nothing else unless you ask."
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                name="phone"
              />
              <TextField
                id="kit-email"
                label="Email"
                optional
                type="email"
                inputMode="email"
                autoComplete="email"
                name="email"
              />
              <TextField
                id="kit-error"
                label="Mobile number"
                type="tel"
                defaultValue="312 555"
                error="That number looks too short. Check it and try again."
                name="phone2"
              />
            </form>
          </Section>

          <Section
            id="choices"
            kicker="Choices"
            title="Whole rows are tappable"
            intro="Native radios underneath, so keyboard, screen readers and forms work without JavaScript. Price and duration live on the row, not behind a click."
          >
            <form className="max-w-reading">
              <ChoiceList
                name="kit-service"
                legend="What would you like to book?"
                defaultValue="cleaning"
                choices={SAMPLE_SERVICES.slice(0, 4).map((s) => ({
                  value: s.id,
                  title: s.name,
                  meta: `${s.minutes} min · ${s.note}`,
                }))}
              />
            </form>
          </Section>

          <Section
            id="times"
            kicker="Times"
            title="Earliest time first"
            intro="It opens on the first day with free times. Fully booked days stay visible but can’t be chosen, so nobody wonders whether they missed something."
          >
            <form className="max-w-reading">
              <SlotPicker name="kit-time" legend="Choose a time" days={SAMPLE_DAYS} />
            </form>
          </Section>

          <Section
            id="progress"
            kicker="Progress"
            title="Three steps, always labelled"
            intro="Words carry the meaning; the bar is just a glance."
          >
            <div className="flex max-w-reading flex-col gap-8">
              <Steps current={1} total={3} label="Choose a visit" />
              <Steps current={2} total={3} label="Choose a time" />
              <Steps current={3} total={3} label="Your details" />
            </div>
          </Section>

          <Section
            id="notices"
            kicker="Notices"
            title="Say what happened, then what happens next"
            intro="No icons, no exclamation marks. The title does the work."
          >
            <div className="flex max-w-reading flex-col gap-3">
              <Notice tone="positive" title="You’re booked">
                We’ve texted your confirmation to •••• 0142.
              </Notice>
              <Notice title="Running a few minutes late?">
                Reply to your confirmation text and we’ll hold your spot for 10 minutes.
              </Notice>
              <Notice tone="caution" title="That time was just taken">
                Here are the next three free times on Thursday.
              </Notice>
              <Notice tone="critical" title="We couldn’t book that">
                Nothing was charged and nothing was booked. Try again, or call{" "}
                {SAMPLE_CLINIC.phoneDisplay}.
              </Notice>
            </div>
          </Section>

          <Section
            id="status"
            kicker="Status & figures"
            title="Figures in the serif, labels in plain words"
            intro="Staff screens lead with what happened this week, not with charts."
          >
            <div className="flex flex-col gap-10">
              <div className="flex flex-wrap gap-2">
                <Tag tone="positive">Booked</Tag>
                <Tag tone="accent">New</Tag>
                <Tag tone="caution">Waiting on reply</Tag>
                <Tag tone="critical">Unhappy visit</Tag>
                <Tag>Held until 9:00 AM</Tag>
              </div>
              <StatGrid>
                <Stat label="Booked online" value="38" note="This week" />
                <Stat label="Past patients back" value="11" note="From 140 texted" />
                <Stat label="Median first reply" value="0:42" note="Minutes:seconds" />
                <Stat label="Missed calls recovered" value="9" note="Of 14" />
              </StatGrid>
            </div>
          </Section>

          <Section
            id="sheet"
            kicker="Sheet"
            title="Secondary tasks slide up; the page stays put"
            intro="A native dialog: focus stays inside, Esc closes it, and it rises from the bottom on phones."
          >
            <Sheet triggerLabel="Change appointment" title="Change your appointment">
              <p className="text-lg text-ink-muted">
                Thu, Mar 12 at 9:30 AM · Cleaning. Pick a new time or cancel — no need to call.
              </p>
              <div className="flex flex-col gap-3">
                <Button size="lg" block>
                  Pick a new time
                </Button>
                <Button variant="secondary" size="lg" block>
                  Cancel this visit
                </Button>
              </div>
            </Sheet>
          </Section>

          <Section
            id="patterns"
            kicker="Patterns"
            title="How the parts combine"
            intro="Static compositions of the Phase 1 screens, to judge hierarchy before any logic exists."
          >
            <div className="flex flex-col gap-16">
              <div className="flex flex-col flex-wrap gap-10 lg:flex-row lg:items-start">
                <PhoneFrame label="Booking · step 2 — choose a time">
                  <PatientHeader />
                  <form className="flex flex-col gap-6 px-5 pt-6">
                    <Steps current={2} total={3} label="Choose a time" />
                    <div className="flex flex-col gap-2">
                      <h3 className="font-display text-4xl text-ink">When suits you?</h3>
                      <p className="text-base text-ink-muted">
                        Cleaning · 45 min ·{" "}
                        <a
                          href="#patterns"
                          className="underline decoration-line-strong underline-offset-4"
                        >
                          Change
                        </a>
                      </p>
                    </div>
                    <SlotPicker name="pattern-time" legend="Choose a time" days={SAMPLE_DAYS} />
                    <ActionBar note="Next: your name and mobile number. Takes about 20 seconds.">
                      <Button size="lg" block>
                        Continue
                      </Button>
                    </ActionBar>
                  </form>
                </PhoneFrame>

                <PhoneFrame label="Booking · confirmed">
                  <PatientHeader />
                  <div className="flex flex-col gap-6 px-5 pt-8 pb-6">
                    <div className="flex flex-col gap-3">
                      <Tag tone="positive">Confirmed</Tag>
                      <h3 className="font-display text-5xl text-ink">Thursday, 9:30&nbsp;AM</h3>
                      <p className="text-lg text-ink-muted">March 12 · Cleaning · 45 min</p>
                    </div>
                    <dl className="flex flex-col divide-y divide-line border-y border-line">
                      <div className="flex flex-col gap-1 py-4">
                        <dt className="text-sm text-ink-muted">Where</dt>
                        <dd className="text-lg text-ink">{SAMPLE_CLINIC.addressLine}</dd>
                      </div>
                      <div className="flex flex-col gap-1 py-4">
                        <dt className="text-sm text-ink-muted">We texted you</dt>
                        <dd className="text-lg text-ink">A confirmation to •••• 0142</dd>
                      </div>
                    </dl>
                    <div className="flex flex-col gap-3">
                      <Button size="lg" block>
                        Add to calendar
                      </Button>
                      <Button variant="quiet">Change or cancel</Button>
                    </div>
                  </div>
                </PhoneFrame>
              </div>

              <figure className="flex flex-col gap-3">
                <div className="rounded-lg border border-line bg-canvas p-5 md:p-8">
                  <div className="flex items-baseline justify-between gap-4">
                    <h3 className="font-display text-3xl text-ink">Call back now</h3>
                    <span className="tabular text-sm text-ink-muted">2 waiting</span>
                  </div>
                  <ul className="mt-6 flex flex-col divide-y divide-line border-y border-line">
                    {[
                      {
                        name: "Grace H.",
                        why: "Missed call at 10:09 PM · we texted back, no reply",
                        age: "Waiting 11 hours",
                        tag: <Tag tone="caution">Waiting on reply</Tag>,
                      },
                      {
                        name: "Owen G.",
                        why: "Asked about whitening on the website · 6:05 PM",
                        age: "Waiting 15 hours",
                        tag: <Tag tone="accent">New inquiry</Tag>,
                      },
                    ].map((row) => (
                      <li
                        key={row.name}
                        className="flex flex-col gap-3 py-4 md:flex-row md:items-center md:gap-6"
                      >
                        <div className="flex min-w-0 flex-1 flex-col gap-1">
                          <div className="flex flex-wrap items-center gap-3">
                            <span className="text-lg font-semibold text-ink">{row.name}</span>
                            {row.tag}
                          </div>
                          <span className="text-base text-ink-muted">{row.why}</span>
                          <span className="text-sm text-ink-subtle">{row.age}</span>
                        </div>
                        <div className="flex gap-2">
                          <Button variant="secondary">Call</Button>
                          <Button variant="secondary">Text</Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
                <figcaption className="text-sm text-ink-subtle">
                  Front desk · Today view, one queue. Rows lead with who and why; actions stay
                  secondary so nothing competes for attention.
                </figcaption>
              </figure>

              <figure className="flex max-w-reading flex-col gap-3">
                <div className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-5">
                  <p className="text-sm text-ink-muted">
                    Text message · {sms.encoding} ·{" "}
                    <span className="tabular">{sms.characters}</span> characters ·{" "}
                    <span className="tabular">{sms.segments}</span>{" "}
                    {sms.segments === 1 ? "segment" : "segments"}
                  </p>
                  <p className="text-lg text-ink">{CONFIRMATION_SMS}</p>
                </div>
                <figcaption className="text-sm text-ink-subtle">
                  Every text names the clinic first and fits in one segment where it can.
                </figcaption>
              </figure>
            </div>
          </Section>

          <Section
            id="left-out"
            kicker="Left out"
            title="Not in this system, on purpose"
            intro="If a screen seems to need one of these, the screen is solving the wrong problem."
          >
            <ul className="grid max-w-reading gap-x-8 gap-y-3 text-lg text-ink-muted sm:grid-cols-2">
              {[
                "Gradients, glows, frosted glass",
                "Emoji or sparkle icons",
                "Rows of three icon cards",
                "Stock photos of smiling desks",
                "Two primary buttons on one screen",
                "Placeholder text as a label",
                "Pop-ups for main steps on phones",
                "Spinners where the page could render",
                "Words like “smart” or “powered by”",
                "Shadows on anything but overlays",
              ].map((item) => (
                <li key={item} className="border-t border-line pt-3">
                  {item}
                </li>
              ))}
            </ul>
          </Section>

          <footer className="py-12 text-sm text-ink-subtle">
            Source of truth: src/ui/tokens.css and src/ui/*.tsx. Checked by pnpm verify:ui.
          </footer>
        </main>
      </div>
    </div>
  );
}
