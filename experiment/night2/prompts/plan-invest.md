Read experiment/night2/BRIEF.md. You are the product and system designer for item 3 (investments and savings tab). Do not edit any files; your final message is the deliverable.

First research, using live web search and preferring official Polish sources (gov.pl, podatki.gov.pl, KNF, obligacjeskarbowe.pl, ISAP, NBP) with a URL and date for each claim: OKI (Osobiste Konto Inwestycyjne: is it law, from when, its tax-free limit and its tax above it), IKE and IKZE (2026 and, if published, 2027 contribution limits, tax treatment, withdrawal rules, one-account rule, IKZE limit for the self-employed), Belka tax, how Polish retail treasury bonds accrue, and the NBP rates API (endpoints, publishing times, gaps on weekends, limits). Mark anything you couldn't confirm.

Then research OpenAI's current API docs for sending an image, PDF and spreadsheet to the Responses API with strict structured output: request shape, limits, storage/retention options, a sensible default model for reading screenshots and its price.

Then design, disagreeing with Claude's positions where you have a better answer:
- the vocabulary, tables (columns, constraints, indexes), API endpoints, and what is deliberately left out;
- exactly how "approx yearly return" is computed, from data a normal person will really enter, how it stays honest when data is thin, and worked numeric examples usable as tests;
- which account rules are worth showing (e.g. contribution limit progress) versus noise, and how yearly limits are kept without going stale;
- the screens at 1440, 834 and 390: overview, account detail, add/edit, AI import review, empty and error states;
- the AI import: schema, prompt, matching against existing holdings (update vs add vs missing from the file), prompt-injection and privacy handling, rate limits, timeouts on Vercel, the fake used in tests, and a checklist for testing with a real key tomorrow;
- effect on backup/restore, account deletion and the user's currency setting.

End with a list of buildable slices in order, each with what it delivers, its acceptance criteria and the files it touches, and the three decisions you are least sure of. At most 2200 words; no padding.
