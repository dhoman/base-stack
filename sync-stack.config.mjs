// Settings for the sync engine: https://github.com/dhoman/sync-stack
// Rules and apps live in .template-sync/.
/** @type {import("sync-stack").Config} */
const config = {
  name: "base-stack",
  profiles: {
    "base-stack": { policies: ["common", "base-stack"] },
    "agents-only": { policies: ["common"] },
  },
  defaultProfile: "base-stack",
  skills: {
    repository: "michaelshimeles/skills",
    names: [
      "before-and-after",
      "code-structure",
      "evidence-driven-testing",
      "greploop",
      "greploop-apps",
      "new-feature",
      "unslop",
    ],
    references: { "AGENTS.md": ".agent-policy/upstream/workflow.md" },
  },
};

export default config;
