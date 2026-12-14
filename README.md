# playwright-bdd-typescript-framework

BDD test framework in TypeScript: Cucumber features run by **Playwright Test** through
[playwright-bdd](https://vitalets.github.io/playwright-bdd), for GUI, API and end-to-end tests, with self-healing
locators and Allure and Extent reports.

The framework lives in [`tests/module-tests/`](tests/module-tests/). This root folder stands for the application
repository: its `package.json` holds the framework's libraries and its `bdd:` scripts.

## Documentation

| Read | For |
|---|---|
| [Framework README](tests/module-tests/README.md) | what it covers, quick start, folder layout |
| [Getting started](tests/module-tests/docs/getting-started.md) | writing a feature, steps, a page object, test data and an API client |
| [Setting it up in an existing repository](tests/module-tests/docs/setup-in-existing-repo.md) | copying the framework into an application repository, step by step |
| [All the docs](tests/module-tests/docs/README.md) | architecture, fixtures, hooks, locators, grids, windows, healing, reports |

## Quick start

```bash
npm install            # in this folder, once
npm run bdd:test       # every scenario
npm run bdd:test:unit  # the framework's own unit tests
```

Every command is in [running-tests.md](tests/module-tests/docs/running-tests.md).
