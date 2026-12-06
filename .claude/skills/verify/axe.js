// Runs axe-core on the current page and lists its violations, worst first.
// Usage, from the repo root: playwright-cli run-code --filename=.claude/skills/verify/axe.js
async (page) => {
  await page.addScriptTag({ path: "web/node_modules/axe-core/axe.min.js" });
  const { violations } = await page.evaluate(() =>
    window.axe.run({ resultTypes: ["violations"] }),
  );
  const rank = { critical: 0, serious: 1, moderate: 2, minor: 3 };
  return violations
    .sort((a, b) => rank[a.impact] - rank[b.impact])
    .map((v) => ({
      impact: v.impact,
      id: v.id,
      help: v.help,
      nodes: v.nodes.map((n) => n.target.join(" ")).slice(0, 5),
      count: v.nodes.length,
    }));
};
