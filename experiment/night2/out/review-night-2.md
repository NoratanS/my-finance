## Findings

1. **Blocker · `web/src/features/investments/InvestmentAccountPage.tsx:224`** · The owner cannot import a screenshot. There is only a placeholder comment. A screen test with `import_available: true` found no import button. **Fix:** connect file selection and paste to the existing draft endpoint, with editable review and explicit confirmation through `holding_changes`.

2. **High · `api/app/models/import_draft/amount.rb:19–30`** · Three decimal places are silently interpreted as thousands. My tests produced ready-to-save rows where `0,125` became 125, `0.050%` became 50%, and a loss of `-1.234` added 1,234 to capital. A misread fractional quantity can therefore become a substantial balance. Swiss `1’234.50` and `1'234.50` both failed. **Fix:** flag ambiguous single separators followed by three digits, parse rates separately and support validated apostrophe grouping.

3. **High · `web/src/features/investments/ValuesDialog.tsx:76–81`** · Monthly deposits masquerade as investment gains. The quick update changes value alone. I doubled a regularly funded holding from 100 to 200 entirely through contributions after one year. The overview reported **300% return**. **Fix:** allow updating cumulative paid-in capital alongside value for holdings that use estimated returns.

4. **High · `web/src/api/refresh.ts:112–120`** · A successful deletion followed by a failed reload leaves contradictory figures without warning. My screen test deleted a 100 PLN account, leaving one 400 PLN account, while the total remained 500 PLN and allocation still included the deleted cash. **Fix:** invalidate the entire derived overview atomically and show a retry notice when refreshing it fails.

5. **High · `api/app/models/investment_account.rb:26–35`** · Each IKE or IKZE receives its own full annual allowance. I created PLN and EUR IKE accounts with 15,000 PLN contributed apiece. Both reported 13,260 PLN remaining despite combined contributions exceeding the [2026 IKE ceiling](https://www.gov.pl/web/rodzina/ike-limit-wplat). **Fix:** track annual progress per owner and pension kind, shared across currency sub-accounts.

6. **High · `web/src/features/investments/AccountDialog.tsx:76–103` · `api/app/models/investment_account.rb:58–62`** · An edit open over New Year transfers last year's contributions into January. My screen test retained 1,200 PLN while the label changed to 2027. Renaming submitted that amount, and Rails recorded it for 2027. **Fix:** send only changed fields, bind contributions to the reviewed year and reject stale edits.

7. **High · `api/app/models/holding_changes.rb:29–41`** · Changing an empty account's currency can silently reinterpret an outstanding draft. I drafted 100 PLN, changed the account to EUR, then submitted the draft unchanged. Rails returned 201 with 100 EUR. Manual creation has the same exposure. **Fix:** require the currency seen when entering amounts and compare it under the account lock.

8. **High · `api/app/models/import_draft.rb:54–70`** · Duplicate detection misses conflicting identifiers when both rows match existing records. I supplied two rows bearing `ABC`, one matching an existing `IWDA` by ISIN and the other matching `ABC` by symbol. Both came back as ordinary updates, assigning both holdings `ABC`. **Fix:** check collisions among the printed identifiers before substituting matched holding IDs.

9. **High · `api/app/models/holding_changes.rb:48–52`** · Draft confirmation protects only the previous value. I corrected capital from 1,000 to 1,200 and renamed a holding after drafting. Confirmation returned 201 and restored the obsolete capital and broker name. **Fix:** compare a holding version on confirmation and preserve user-assigned names unless explicitly changed.

10. **Medium · `api/app/models/yearly_return.rb:13–22`** · An unchanged valuation generates a different annual return every day. A holding bought for 100 and valued at 121 after one year returned 10% when inspected a year later, although its recorded performance was 21%. **Fix:** annualize through `valued_on` and require sufficient history at that date.

11. **Medium · `api/app/models/exchange_rate.rb:25–39`** · A delayed publication can cost an entire working day's update. On Tuesday afternoon my stub returned Monday's table. Rails marked it fresh and scheduled Wednesday's retry. [NBP publishes Table A on working days by 12:15](https://nbp.pl/statystyka-i-sprawozdawczosc/kursy/informacja-o-terminach-publikacji-kursow-walut/). **Fix:** distinguish successful retrieval from current publication and retry delayed tables after 15 minutes.

12. **Medium · `web/src/features/investments/AccountDialog.tsx:44–45`** · A saver who knows their balance but lacks an interest rate cannot finish setup. Leaving it blank produced a raw regular-expression validation error in my screen test. Entering zero falsely increases return coverage. **Fix:** map blank rates to null and give invalid numbers a readable message.

## Product verdict

- Conversion through PLN, per-holding half-up rounding, capital weighting, zero losses, missing rates and display-currency changes checked out. The configured 2026–27 pension amounts match official publications.
- First due refresh costs 12 SQL statements and one synchronous HTTP call versus six statements warm. A stalled request took 5.02 seconds, then 0.01 seconds cached. Refresh requires a visit.
- The overview is useful, but account-level returns need coverage too. One złoty earning 8% can headline a 10,000 PLN account.
- Prioritize screenshot review and quick capital updates. Spreadsheet import and tax descriptions are secondary to making those monthly tasks effortless.
- Existing focused tests passed. Reproductions used temporary tests and stubs, with no OpenAI calls. The worktree is clean.