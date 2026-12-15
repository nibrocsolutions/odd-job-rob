export const offerings = [
  {
    slug: "software",
    title: "Software",
    summary: "Websites, web apps, and small software.",
    detail:
      "A straightforward business site, a small web app, or a repair on something you already run. The work is scoped before it starts, and it stays small enough for one person to finish.",
    examples: ["A brochure site", "A small web app for a shop", "A fix on software you already have"],
  },
  {
    slug: "hvac",
    title: "Light HVAC",
    summary: "Limited heating and cooling jobs.",
    detail:
      "Checking refrigerant and replacing a capacitor are the kind of calls this covers. A full system install, a change-out, or work that needs a license Rob does not hold is a job he will turn down.",
    examples: ["Checking refrigerant levels", "Replacing a capacitor"],
  },
  {
    slug: "fixtures",
    title: "Light fixtures",
    summary: "Replacing a fixture that is already there.",
    detail:
      "Taking down an existing fixture and putting the replacement up. New circuits and whole-room rewires are outside this.",
    examples: ["Swap an existing ceiling light", "Replace a fixture you already bought"],
  },
  {
    slug: "wifi",
    title: "Home Wi-Fi",
    summary: "Setup and a health check.",
    detail:
      "Getting a home network standing, or finding out why the one you have is unreliable. This is a check and a setup, not a cable run through the walls.",
    examples: ["New router setup", "A health check when the signal keeps dropping"],
  },
  {
    slug: "household",
    title: "Household",
    summary: "Picture hanging and similar small jobs.",
    detail:
      "Frames on the wall, and other household jobs that are limited, clear, and easier with someone careful.",
    examples: ["Hanging pictures", "A short list of small mounting jobs"],
  },
  {
    slug: "other",
    title: "Other odd jobs",
    summary: "If it is small and clear, ask.",
    detail:
      "The shop is named for the work that falls between a specialist and a free afternoon. If the job is bigger than one person, or it needs a trade license, Rob will say so.",
    examples: ["A defined errand around the house", "A small job that does not fit the list"],
  },
] as const;
