You are an independent reviewer of the new Investments & savings tab. Read docs/agents/standards.md, GLOSSARY.md, docs/adr/0022 and 0023, then the code: api/app/models/{investment_account,holding,holding_changes,yearly_return,exchange_rate,exchange_rate_refresh,nbp_table,import_draft,import_file,import_quota,holding_extraction}*, their controllers and resources, backup/investments.rb, and web/src/features/investments.

Security is reviewed by someone else and is out of scope. The owner wants an overview of all their assets in one place, kept up by hand in a few minutes a month: total value, approximate yearly return, the split, and holdings filled in from a screenshot of a broker's app. Judge whether it does that well and correctly:
- Are the sums right: conversion through PLN, rounding, the total against its parts, the return's weights and coverage, IKE and IKZE limits and the turn of the year, zero and missing values, currencies of the user and of the account changing?
- Do the rates arrive every working day without a background worker, survive the NBP service being down, and never hold up the page for long? What does the first visit of the day cost?
- Does the draft from a statement ever propose a wrong amount as if it were right? Think of Polish, English and Swiss number formats, negative profits, quantities, fractions, cash, sub-accounts in other currencies, two rows with one symbol, renamed holdings.
- What will annoy the owner in the third month of use? What is missing that they'd expect from what they asked for, and what is there that nobody needs?

You may run tests: `source experiment/bin/lane-env LANE` in every shell, Postgres on 127.0.0.1:5442, databases prepared with `bin/rails db:prepare`; web tests under `flock $WEB_SUITE_LOCK`. Prove a suspected bug with a throwaway test when you can, then remove it. Never call OpenAI (use OPENAI_FAKE=1 or stubs). Leave no changes behind and run no git writes.

Report at most 12 findings, most serious first: severity · path:line · what goes wrong and for whom · proof · smallest fix. Then at most five lines on the product questions. Leave out style and anything you wouldn't defend. At most 1000 words.
