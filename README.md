# VaaniPay

[Try VaaniPay](https://vaanipay-sarvam.vercel.app/) · [Watch the captioned demo](https://vaanipay-sarvam.vercel.app/demo)

**“Send ₹250 to Riya.”** VaaniPay reads back **Riya Shah**, `riya@demo` and **₹250**. If you meant ₹50, say “Fifty rupees” after the tone. VaaniPay reads back the new amount and waits for a separate confirmation. If you hear the wrong name, say “Cancel.”

Built for Gen Z users, VaaniPay helps you catch a wrong recipient or amount before you pay. It also shows what the purchase would leave in your weekly budget. Voice checkout works in 11 languages.

**All payments are simulated.** The wallet and saved contacts are fictional. The app has no bank or UPI connection and cannot verify real recipients or detect scams.

<p align="center">
  <img src="docs/home.png" width="31%" alt="Home offers Tap to speak with ₹3,500 left this week.">
  <img src="docs/voice-review.png" width="31%" alt="Review shows Riya Shah, riya@demo and ₹250. Nothing has been paid yet.">
  <img src="docs/voice-receipt.png" width="31%" alt="The confirmed ₹250 demo payment to Riya leaves ₹3,250 this week.">
</p>

[Run locally](#run-locally) · [Pay by voice](#pay-by-voice) · [Gujarati walkthrough](#try-the-gujarati-demo) · [Ask Vaani](#ask-vaani-and-expense-notes) · [Sarvam features](#sarvam-features) · [Tests](#tests)

The [demo video](demo/demo.mp4) shows how to correct an extra zero on a ₹50 chai, spot a lookalike UPI ID and hear a weekly budget warning in Hindi. It uses scripted speech and shortens the waits. [English captions](demo/demo.vtt) · [15-second Hindi price check](https://drive.google.com/file/d/1pmieyZtZaFaH5YAL1o-73eGncWG9b8pV/view)

Built for the **Save More Money** track of the [Sarvam Year-End Hackathon](https://www.sarvam.ai/year-end-hackathon#tracks). This project revisits the checkout idea from an earlier VaaniPay simulator.

## Run locally

Use Node.js 22.12 or newer. There are no packages to install.

```sh
git clone https://github.com/TatvagnaTandel/vaanipay-sarvam.git
cd vaanipay-sarvam
node server.mjs
```

Open [VaaniPay on port 4397](http://127.0.0.1:4397/). A fresh wallet holds ₹8,000. With ₹4,500 reserved for rent, you can spend ₹3,500.

- **Without a key**, select **Send ₹250 to Riya** on Home to see the payment review. You can also try the [recipient check](#try-the-recipient-check), [weekly budget](#try-the-weekly-budget), [tracker CSV](#use-a-tracker-csv), manual checkout and history.
- **For live speech and custom questions**, copy [`.env.example`](.env.example) to a private `.env` beside `server.mjs`. Set `SARVAM_API_KEY` to your [Sarvam key](https://indus.sarvam.ai/key-management). [Voice Agents and Cowork](#private-demo-agents) need separate settings.

The server reads `.env` on each request. Environment variables take precedence. Keep the server on loopback. It has no user accounts or shared usage limits. Sarvam calls can use credits.

## Pay by voice

Use fictional details and never speak a PIN. For the example above, start with an empty history, the default budget and no tracker total.

1. On Home, tap **Tap to speak**. Allow microphone access if prompted. After the tone, say **“Send 250 rupees to Riya.”**
2. Listen for **Riya Shah**, the spelled-out ID `riya@demo` and **₹250**. The microphone is muted during the readback. The review shows **Not paid yet** and ₹3,250 left if you pay.
3. After the next tone, say **“I confirm this payment”** or **“Cancel.”** VaaniPay reads the result and returns home. A confirmation adds one ₹250 payment to **History**. Cancellation leaves ₹3,500 available.

One tap starts each new order. After that, the payment flow uses voice. Wait for the tone before each reply. There is no wake word or background listening. You can also start with “How much can I spend?” or “How much have I spent?”

| If you hear… | What to do |
| --- | --- |
| The wrong amount | Say the new amount, such as **“Fifty rupees.”** Listen to the revised details and confirm or cancel after the next tone. You cannot change a fixed price by voice. |
| The wrong recipient | Say **“Cancel.”** Start a new order with the full name and amount. A request to swap recipients cannot approve the payment. |
| A request to try again | Repeat the full order or your reply. You get up to three attempts at each step. If all three attempts are unclear, the session ends without payment. |
| A budget warning | With a ₹500 limit, try **“Pay Aman 600 rupees.”** After the warning and tone, say **“Okay, make it 300.”** Check Aman Patel, ₹300 and ₹200 left before confirming. |

The UPI Lite demo accepts ₹1 to ₹1,000 for Riya Shah, Aman Patel, Neha Rao or Papa. If **Check UPI request** is on, the spoken name and amount must match the selected contact, agreed price and requested amount.

### Try the wallet warning

Open **Profile** to choose **Friendly**, **Sarcastic** or **Calm and clear**, preview the voice with **Read aloud**, or turn on **Larger text**. Sarcastic is the default. The same checks apply to every voice.

Two seconds after you tap **Tap to speak**, a question offers an over-budget example. Ignore it to continue your order. Tap it to stop the microphone and hear a warning for a purchase ₹500 over budget. The example leaves your history unchanged. For an editable example, choose **Wallet → Try going over budget**.

<p align="center">
  <img src="docs/wallet-voice.png" width="31%" alt="Profile offers three wallet voices, Read aloud and Larger text.">
  <img src="docs/listening.png" width="31%" alt="The orange ring responds to speech while the optional budget example is visible.">
  <img src="docs/overspend.png" width="31%" alt="The wallet blocks a ₹4,000 example because it exceeds the budget by ₹500.">
</p>

### How voice confirmation works

The [voice flow](voice-pay.mjs) sends short recordings to Saaras. Order attempts include hints for the four contacts. Confirmation attempts omit those hints. VaaniPay [parses simple orders locally](spoken-order.mjs) and uses Sarvam 105B for other requests. It checks the name and amount against the transcript.

Only a separate [accepted confirmation phrase](lite-copy.mjs) can approve the current details by voice. “Yes” or “Make it 300 and confirm” will not approve an English order. The app rejects approval if the details change or the review is over five minutes old. Speech recognition can miss a word such as “don't” and cannot verify who spoke.

Voice checkout requires microphone permission, Web Audio, MediaRecorder and a secure context such as the local loopback address. During readback, press Escape or leave the tab to end the session. Spoken cancellation works after the tone. Settings, file selection, QR scans and navigation use the screen.

## Change the language

Tap the language beside your profile photo. A checkmark marks the current choice. Pick a language to change the screen and spoken prompts together. The browser remembers your choice. With a keyboard, use the arrow keys and Enter to choose, or Escape to close the list.

## Try the Gujarati demo

Start with an empty history and the default ₹3,500 weekly budget. Leave **Check UPI request** off.

1. Open **Wallet → Check a purchase** and select **Shoes** at ₹3,000. Tap **Review purchase**, **Confirm ₹3,000**, then **Done**. After reserving ₹4,500 for rent, you have ₹500 left to spend.
2. Choose **ગુજરાતી** in the header. Tap **બોલવા માટે ટૅપ કરો** and allow microphone access. After the tone, say **“રિયાને 250 રૂપિયા મોકલો”** (send ₹250 to Riya).
3. Listen for ₹500 available this week, ₹250 after payment and the spelled-out ID `riya@demo`. VaaniPay asks **“રિયા શાહને 250 રૂપિયા મોકલું?”** (shall I send ₹250 to Riya Shah?).
4. After the next tone, say **“પેમેન્ટ કન્ફર્મ”** to record the demo payment or **“રદ કરો”** to cancel. A successful payment leaves ₹4,750 in the wallet and ₹250 available this week.

<p align="center">
  <img src="docs/gujarati-confirmation.png" width="36%" alt="Gujarati voice review shows ₹500 available, ₹250 to Riya Shah at riya@demo and ₹250 after payment.">
  <img src="docs/gujarati-receipt.png" width="36%" alt="Gujarati demo wallet receipt confirms one ₹250 payment and ₹250 left this week.">
</p>

## Try the recipient check

Start with an empty history and the default weekly budget. Open **Wallet → Check a purchase**.

1. Select **Shoes** at ₹3,000. Open **Check recipient**, choose **Try a lookalike**, then **Check recipient**. The ID `r1ya@demo` differs from Riya’s saved ID `riya@demo`, so payment is blocked.
2. Reopen **Check recipient** and choose **Use contact ID**, then **Check recipient**. Tap **Review purchase** to hear the budget, recipient and ID. Choose **Cancel** to keep the full ₹8,000.
3. Turn on **Check UPI request**. Tap **Listen** to hear the difference between ₹3,000 and ₹3,300. Decline it. The ₹300 extra appears separately from spending in **History**.

For a manual purchase, tap the confirmation button showing the amount. In the web app, **Confirm by voice** is also available for unblocked purchases up to ₹1,000. It reads the details again before listening. The offline Android package has no voice confirmation. The app compares the requested ID with the selected fictional contact, ignoring letter case. It blocks unknown IDs, invalid formats and IDs belonging to other contacts.

**A match cannot establish that a real ID is safe.** VaaniPay cannot verify a bank beneficiary or query a fraud database. The [I4C suspect repository](https://cybercrime.gov.in/Webform/suspect_search_repository.aspx) opens separately for a manual lookup. VaaniPay does not send the entered ID to I4C.

## Check a purchase

<p align="center">
  <img src="docs/hindi.png" width="36%" alt="Hindi checkout blocks a ₹2,500 UPI request for ₹250 noodles, a difference of ₹2,250.">
  <img src="docs/history.png" width="36%" alt="History shows ₹650 paid for groceries, ₹300 in declined extra charges and one over-budget attempt.">
</p>

The Hindi example shows a misplaced zero. The separate History example shows how VaaniPay counts a declined charge without adding it to spending.

Enter whole rupees from ₹1 to ₹99,999. These examples use a fresh ₹8,000 wallet, ₹4,500 reserved for rent and the default weekly budget.

| Agreed | Requested | Result for a matching recipient |
| ---: | ---: | --- |
| ₹3,000 | ₹3,300 | Blocked. The request is ₹300 higher, even though ₹200 would remain after rent. |
| ₹3,000 | ₹3,000 | Ready for review. You would have ₹500 left this week. |
| ₹4,000 | ₹4,000 | Blocked. You would be ₹500 short on rent. |

Both higher and lower requests are blocked. [Budget calculations](budget.mjs) run locally. A model can suggest how to interpret a question, but it cannot change your balance or approve a payment.

To hear the wallet warn you, leave **Check UPI request** off, enter ₹4,000 and press Enter. Use **Listen** if your browser blocks autoplay. The default speech model uses the selected wallet voice.

## Try the weekly budget

Tap **Weekly budget** in the wallet to set a limit from ₹1 to ₹3,500. The editor shows spending so far, the money left after rent and the amount you can still spend. The weekly allowance accounts for completed demo payments and any tracker total you apply. Both tap and voice checkout use the lower of the remaining weekly allowance and the wallet balance after rent.

For example, with only the ₹3,000 shoes in your history, lower the limit to ₹3,200. You still have ₹500 after rent, but only ₹200 left in the weekly budget. A ₹250 payment is now ₹50 over budget. It is blocked before confirmation.

The spending counter resets every Monday at midnight in India. The balance and saved limit carry over. **History → Payment checks** compares this week's spending with the same point last week. It also shows the total extra amount on declined requests, over-budget attempts and UPI ID warnings. These checks cover the demo history and do not measure real savings.

**History → Reset demo** clears the local entries and warning counts and restores ₹8,000. It keeps your chosen weekly limit, voice and any current tracker total.

### Hear the last seven days in Hindi

Open **History → Last 7 days** and select **Dub in Hindi**. This recap covers the previous seven days, even across a Monday reset. In this example, the wallet paid ₹550 and declined ₹50 in extra charges. Only ₹550 goes into the spoken total.

If the Hindi subtitles fail the amount or demo label check, VaaniPay skips the dub. It reads the original total in Hindi and identifies the replacement recording below the **Replay** button.

<p align="center">
  <img src="docs/hindi-recap.png" width="44%" alt="Last 7 days shows ₹550 paid, ₹50 declined and a message that the original total is being read in Hindi.">
</p>

## Ask Vaani and expense notes

Open **Wallet** and choose **Ask Vaani** or **Expense note**. Type a message or select **Speak**. Stop recording or wait up to 25 seconds. Review the text and tap **Check**.

| Tool | Try it with ₹2,950 available | What happens |
| --- | --- | --- |
| **Ask Vaani** | “Can I afford a 1000 rupee dinner?” | The answer shows ₹2,950 available, ₹1,000 for dinner and ₹1,950 left. Tap **Listen** to hear it. The question creates no payment. |
| **Expense note** | “Tea for 120 rupees” | Choose **Dining** if prompted. The preview shows ₹2,830 left. **Use at checkout** carries the note and amount into a separate review. Closing the note stops narration. |

<p align="center">
  <img src="docs/ask-vaani.png" width="38%" alt="Ask Vaani compares a ₹1,000 dinner against ₹2,950 available and shows ₹1,950 left.">
  <img src="docs/expense-note.png" width="38%" alt="A ₹120 tea note is ready for checkout after selecting Dining. Nothing has been paid.">
</p>

Use one whole price in digits with ₹ or “rupees” for affordability questions. If a transcript spells out the amount, edit it before tapping **Check**. A ₹3,000 dinner with the same budget would show **₹50 over budget**.

## Use a tracker CSV

Keep your expense tracker and use VaaniPay to check the next purchase. The web app exchanges files manually. It has no background access to your tracker.

1. With an empty demo wallet history and a ₹3,500 limit, open **Wallet → Tracker CSV → Try sample**. Check the two expenses totalling ₹2,850 and the excluded income. Tap **Use this total**.
2. The weekly allowance drops to ₹650. The demo wallet still holds ₹8,000. Go to **Home → Tap to speak** and say “Pay Aman 300 rupees.” The review should show ₹350 left after payment. Confirm or cancel by voice.
3. Return to **Wallet → Tracker CSV** to remove the total or download **Export demo payments**. Test imports in a sandbox ledger because these payments are fictional.

For another tracker, choose a UTF-8 CSV with a header row, a date and an INR amount. The [importer](tracker-csv.mjs) accepts comma, tab and semicolon delimiters up to 2 MiB, 128 columns and 20,000 data rows. Check the selected columns and day/month order. ISO dates work directly. It uses the calendar date as written, Monday through today in India. Choose positive or negative expenses, or map a type column where Expense, Debit and DR count. A column named Currency must contain INR or ₹ for this week. Without that column the app assumes INR.

The preview shows the included count, skipped rows and exact total. VaaniPay rounds up once to a whole rupee for the budget. Reimporting replaces the saved total. It expires on Monday and stays separate from the demo history, spending answers and Cowork recap. Refresh the file after spending elsewhere.

The [download](tracker.mjs) includes all confirmed demo payments with Date, Amount, Type, Category, Currency and ID. It omits notes, payee details and skipped or declined requests. Map columns as required by your tracker and import each ID only once. VaaniPay skips rows that retain the exact `VP-DEMO-…` ID in a cell. If the tracker drops IDs, remove those demo rows before bringing the file back.

## Sarvam features

Checkout, recipient prompts, budget checks and spoken receipts support 11 languages.

English · हिन्दी · ગુજરાતી · मराठी · বাংলা · தமிழ் · తెలుగు · ಕನ್ನಡ · മലയാളം · ਪੰਜਾਬੀ · ଓଡ଼ିଆ

| Where | What happens |
| --- | --- |
| **Listen**, **Review purchase** and receipts | [Bulbul](voice.mjs) reads validated amounts, demo contact details and the payment outcome. The recorded demo uses Sarvam's latest TTS model. Voice-payment confirmations and receipts use Bulbul Flash to reduce the wait for new amounts. |
| **Pay by voice** and **Ask Vaani → Speak** | [Saaras](hearing.mjs) transcribes the payment turns or a question of up to 25 seconds. You can edit a question before tapping **Check**. |
| **Ask Vaani → Check** | [Sarvam 105B](advice.mjs) identifies purchases and spending questions. It also interprets [spoken payment orders](spoken-order.mjs). The app checks the amounts and confirmation phrase locally. |
| **Ask Vaani → Compare answers** | [Token Factory](advice.mjs) provides a second reading alongside 105B. Try the shoes example and compare the two readings of ₹3,000 and ₹3,300. |
| **Review purchase** in the assistant | [Sarvam Prism](advice.mjs) suggests a category from the submitted text or receipt merchant. Choose one yourself if the result is uncertain or conflicts with the interpreted purchase. |
| **Expense note** | [Dictate](hearing.mjs) turns speech into editable text. The note follows the draft into checkout and is stored locally with the resulting history entry. |
| **Scan receipt → Try sample receipt** | [Document AI](receipt.mjs) extracts Cedar Lane Market, 26 December 2026 and ₹650 from the [sample receipt](docs/sample-receipt.png). Extraction uses `en-IN`. Use a demo PNG or JPEG up to 2 MiB. A receipt never selects a recipient. |
| **Translate** | [Sarvam Translate and Mayura](translate.mjs) translate a generated explanation. Hindi checkout uses Mayura for English output. Other languages use an English source and Sarvam Translate for Hindi output. The app verifies amounts and payment status, keeps the original visible and uses local wording for a tighter weekly cap. |
| **Ask Vaani → Talk to an agent** | [Voice Agents](call.mjs) explains the current checkout in a live browser conversation. Ask what you would have left or why a payment is blocked. This agent has no payment controls. |
| **History → Dub in Hindi** | [Content Studio](dub.mjs) dubs an English recap of the last seven days' paid total. The app checks the Hindi subtitles for the amount and demo label before playback. If that check fails, it discards the dub and labels a separate Hindi reading generated from the original total with Sarvam speech synthesis. Dubbing takes extra credits and may take a few minutes. |
| **History → Ask Cowork** | [Cowork](cowork.mjs) reviews seven-day totals and selects a tip in your language. VaaniPay verifies every returned figure and checks the tip against the supplied options. **Copy for Cowork** also works offline and lets you review the prompt before pasting it yourself. |

## Private demo agents

These two controls appear independently after you configure their settings and reload the page. Both were tested with live Sarvam services in English and Gujarati using synthetic examples. Neither agent can change the ledger.

### Talk to an agent

1. Create a private [Voice Agent](https://docs.sarvam.ai/voice-agents/deploy/sdks/web) with a string input named `checkout`. Include it in the model context and reference the variable in the instructions. Allow the checkout languages you want to test. Leave external tools and telephone routing off.
2. Tell the agent to explain the supplied demo snapshot in the selected language. Treat `price` as the agreed price, `cost` as the requested amount and `blocked` as final. Explain the weekly balance and any mismatch. Never request a PIN, authorize a payment or say a transfer occurred.
3. Commit a private agent version in Sarvam. Add `SARVAM_VOICE_ORG_ID`, `SARVAM_VOICE_WORKSPACE_ID`, `SARVAM_VOICE_APP_ID` and a dedicated [Voice Agents API key](https://docs.sarvam.ai/voice-agents/settings/api-key) as `SARVAM_VOICE_API_KEY` in `.env`.

Try a ₹250 purchase with ₹500 left this week. Ask “How much would I have left?” The screen shows ₹250 after payment. **Stop** ends the conversation. Use **Tap to speak** on Home to start a separate simulated payment.

### Ask Cowork

1. Create a private [Cowork](https://indus.sarvam.ai/indus) agent with all tools and connectors off. Give it these instructions.

   > Use only the latest demo recap. Return plain JSON with exactly total, declined, categories and tip. Copy every number and category key unchanged. If declined is positive, copy the last supplied tip. Otherwise copy the most useful tip from the supplied choices. Use no tools.

2. Start a dedicated chat in its Playground. Use the [Sarvam CLI](https://docs.sarvam.ai/managed-agents/cli/commands#agents-made-in-the-cowork-app) signed in as the owner to find it with `sarvam agents list` and `sarvam agents sessions list <agent>`. Put the **session ID** in `SARVAM_COWORK_SESSION_ID` alongside `SARVAM_API_KEY`. VaaniPay continues this private chat.
3. Decline a ₹3,300 request for ₹3,000 shoes and pay ₹650 for groceries. Open **History → Ask Cowork**. Check that spending stays at ₹650, declined extras stay at ₹300 and the suggestion appears beneath the totals.

## Data and credits

Use synthetic data only. The language setting, weekly limit and ledger stay in browser storage. CSV files are parsed in the browser. Only the week and aggregate paise are saved from an import. Voice checks can send budget amounts derived from that total to Sarvam. Keys stay on the server. Never enter real credentials, account information or private receipts.

- Sarvam processes recordings, speech prompts, receipt images and generated summaries when you use those tools. **Check** sends the submitted question or note to 105B and Prism, and to Token Factory if you select comparison. Scanned merchant names also go to Prism.
- The app checks the recipient field locally. Speech uses fictional contacts and excludes unrecognized IDs. The [server](samvaad.mjs) signs a single-use WebSocket URL for Voice Agents. The browser sends the selected language, simulated checkout figures, recipient check result, blocked status and microphone audio. Closing the dialog or hiding the tab stops the microphone.
- **Ask Cowork** sends the language, aggregate amounts and preset tips. It excludes individual transactions, notes and recipient IDs. The dedicated [Cowork session](https://docs.sarvam.ai/managed-agents/features/sessions-and-history) retains previous turns and accepts one at a time. Use it for one demo user only. **Reset demo** clears local entries only.

API calls can use credits. The server keeps up to 32 speech requests in memory and saves up to 96 generated Hindi WAV files in `~/.cache/vaanipay/hi/` across restarts. Replays reuse the exact spoken text, model, language and voice settings. A new prompt may take a few seconds to generate. These files can contain demo names, amounts and balances. To clear them, stop the server and remove that folder. Microphone recordings are never saved there.

The page reuses a pending or finished Hindi dub while the seven-day total stays the same. Reloading and requesting another dub can start another paid job.

## Tests

```sh
node --test ./*.test.mjs
```

The Node tests use mocked provider responses and need no key. They cover the Monday reset, rent protection, recipient checks, voice commands, browser audio cleanup, localized prompts, history, translation checks, aggregate-only Cowork requests, cancellation and server routes.

For browser checks, start the local app in one terminal. In a second terminal with Playwright and Chromium already available, run the checks below. Each uses isolated browser storage and simulated service replies.

```sh
node qa/affordability.cjs
node qa/expense-note.cjs
node qa/note-audio.cjs
node qa/recap.cjs
node qa/voice-flow.cjs
```

The [12 voice scenarios](qa/voice-flow.cjs) use a virtual microphone and controlled transcripts to test corrections, retries, cancellation and late approvals. They do not measure recognition accuracy across accents, physical microphone behavior or live dubbing quality.

The screenshots show the local app with fictional data. The new checkout and assistant screenshots use simulated microphone input and service replies. The Hindi recap example uses a simulated subtitle rejection and a recorded Sarvam reading of the demo total.
