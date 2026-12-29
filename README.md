# VaaniPay

**The noodles cost ₹250. The UPI request says ₹2,500.** VaaniPay catches the extra zero, blocks the payment and explains the difference aloud.

When the price and recipient match, VaaniPay tells you how much you can spend this week, what the payment would leave and who would receive the money. You can review the details by tapping or speaking in any of 11 languages.

**All payments are simulated.** The wallet, contacts and UPI Lite flow are fictional. VaaniPay has no connection to a bank or the UPI network.

<p align="center">
  <img src="docs/home.png" width="31%" alt="VaaniPay home with Tap to speak, four saved contacts and ₹3,500 left this week.">
  <img src="docs/listening.png" width="31%" alt="An orange ring lights up while VaaniPay listens. The over-budget demo is available below it.">
  <img src="docs/overspend.png" width="31%" alt="The talking purse blocks a ₹4,000 example because it exceeds the weekly budget by ₹500.">
</p>

[Run locally](#run-locally) · [Pay by voice](#pay-by-voice) · [Try the Gujarati demo](#try-the-gujarati-demo) · [Use a tracker CSV](#use-a-tracker-csv) · [Sarvam features](#sarvam-features)

**Try the voice demo.** In the [local app](#run-locally), select **Tap to speak**. After two seconds, tap the question about going over budget. The wallet speaks the warning on the same screen. The screenshots here show this version.

The [public demo](https://vaanipay-sarvam.winners-0695.chatgpt.site/) uses an earlier interface. Tap **Pay Riya 250 rupees** there to hear a recorded Sarvam confirmation without a key, or [watch the 15-second Hindi price check](https://drive.google.com/file/d/1pmieyZtZaFaH5YAL1o-73eGncWG9b8pV/view).

Built for the **Save More Money** track of the [Sarvam Year-End Hackathon](https://www.sarvam.ai/year-end-hackathon#tracks). This project revisits the checkout idea from an earlier VaaniPay simulator.

## Run locally

Use Node.js 22.12 or newer. There are no packages to install.

```sh
git clone https://github.com/TatvagnaTandel/vaanipay-sarvam.git
cd vaanipay-sarvam
node server.mjs
```

Open [127.0.0.1:4397](http://127.0.0.1:4397). You can try the [price and recipient checks](#try-the-recipient-check), weekly budget, written prompts, manual checkout and history without an API key.

For speech and the assistant, copy [`.env.example`](.env.example) to a private `.env` beside `server.mjs` and add your [Sarvam key](https://indus.sarvam.ai/key-management). The [two private agents](#private-demo-agents) have additional settings.

```dotenv
SARVAM_API_KEY=your_key_here
```

The server reads the file on each request. Environment variables take precedence. Keep the server on loopback. It has no user accounts or shared usage limits. Voice input requires microphone permission.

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

## Try the weekly budget

Tap **Weekly budget** in the wallet to set a limit from ₹1 to ₹3,500. The editor shows spending so far, the money left after rent and the amount you can still spend. The weekly allowance accounts for completed demo payments and any tracker total you apply. Both tap and voice checkout use the lower of the remaining weekly allowance and the wallet balance after rent.

For example, after buying the ₹3,000 shoes, lower the limit to ₹3,200. You still have ₹500 after rent, but only ₹200 left in the weekly budget. A ₹250 payment is now ₹50 over budget. It is blocked before confirmation.

The spending counter resets every Monday at midnight in India. The balance and saved limit carry over. **History → Payment checks** compares this week's spending with the same point last week. It also shows the total extra amount on declined requests, over-budget attempts and UPI ID warnings. These checks cover the demo history and do not measure real savings. The seven-day recap uses a separate rolling window.

**History → Reset demo** clears the local entries and warning counts and restores ₹8,000. It keeps your chosen weekly limit, voice and any current tracker total.

## Use a tracker CSV

Keep your expense tracker and use VaaniPay to check the next purchase. The web app exchanges files manually. It has no background access to your tracker.

1. With an empty demo wallet history and a ₹3,500 limit, open **Wallet → Tracker CSV → Try sample**. Check the two expenses totalling ₹2,850 and the excluded income. Tap **Use this total**.
2. The weekly allowance drops to ₹650. The demo wallet still holds ₹8,000. Go to **Home → Tap to speak** and say “Pay Aman 300 rupees.” The review should show ₹350 left after payment. Confirm or cancel by voice.
3. Return to **Wallet → Tracker CSV** to remove the total or download **Export demo payments**. Test imports in a sandbox ledger because these payments are fictional.

For another tracker, choose a UTF-8 CSV with a header row, a date and an INR amount. The [importer](tracker-csv.mjs) accepts comma, tab and semicolon delimiters up to 2 MiB, 128 columns and 20,000 data rows. Check the selected columns and day/month order. ISO dates work directly. It uses the calendar date as written, Monday through today in India. Choose positive or negative expenses, or map a type column where Expense, Debit and DR count. A column named Currency must contain INR or ₹ for this week. Without that column the app assumes INR.

The preview shows the included count, skipped rows and exact total. VaaniPay rounds up once to a whole rupee for the budget. Reimporting replaces the saved total. It expires on Monday and stays separate from the demo history, spending answers and Cowork recap. Refresh the file after spending elsewhere.

The [download](tracker.mjs) includes all confirmed demo payments with Date, Amount, Type, Category, Currency and ID. It omits notes, payee details and skipped or declined requests. Map columns as required by your tracker and import each ID only once. VaaniPay skips rows that retain the exact `VP-DEMO-…` ID in a cell. If the tracker drops IDs, remove those demo rows before bringing the file back.

## Pay by voice

Use fictional details and never speak a PIN. For a preview without microphone access, tap **Send ₹250 to Riya** on the home screen.

1. Select **Tap to speak** and allow microphone access if prompted. After the tone, say “Pay Aman 300 rupees.” The orange ring lights up as you speak.
2. Listen for Aman Patel, `aman@demo` and ₹300. With the initial ₹3,500 allowance, you would have ₹3,200 left. The app mutes the microphone during this readback.
3. After the second tone, say **“I confirm this payment”** or **“Cancel”**. VaaniPay reads the result aloud and returns home. Check **History** for completed payments.

**Try correcting the amount.** With an empty history and no tracker total, set the weekly budget to ₹500. Say **“Pay Aman 600 rupees.”** When VaaniPay blocks it, wait for the tone and say **“Okay, make it 300.”** You’ll hear Aman Patel, ₹300 and ₹200 left. Wait for the next tone and confirm or cancel. Changing the amount always requires a fresh review. This also works before confirming an affordable transfer. A request with a fixed price can’t be changed by voice.

**Profile → Wallet voice** lets you choose Friendly, Sarcastic or Calm and clear. Select **Read aloud** to hear a sample in your chosen language. Sarcastic is the default. The same budget and recipient checks apply to all three.

**Try the over-budget warning.** Two seconds after you select **Tap to speak**, VaaniPay asks if you want to try going over budget. Ignore it to continue your payment. It disappears before confirmation.

Tap the question and the microphone stops. VaaniPay plays a warning in your language for a purchase ₹500 above your remaining budget, then returns home. The example leaves your balance and history unchanged. For an editable price and category, use **Wallet → Try going over budget**.

Each tap starts one request. You can also ask “How much can I spend?” or “How much have I spent?” The UPI Lite demo accepts ₹1 to ₹1,000 for Riya Shah, Aman Patel, Neha Rao or Papa. When **Check UPI request** is on, the spoken recipient and amount must match the selected contact, agreed price and requested amount.

**If VaaniPay misses a word**, wait for the next tone and try again. You get up to three attempts to give a name and amount, then up to three attempts to confirm or change the amount. Say **“Cancel”** at either step to stop. After three unclear attempts, the session ends without a payment.

The [voice flow](voice-pay.mjs) sends short recordings to Saaras. Only the opening request includes recognition hints for the four fictional contacts. VaaniPay [parses simple payment commands locally](spoken-order.mjs) and asks Sarvam 105B to interpret other requests. It checks the name and amount against the transcript.

VaaniPay finishes reading the details before listening for a separate [confirmation or cancellation phrase](lite-copy.mjs). Only an explicit confirmation can complete the payment. Changing the checkout, leaving the tab or letting the five-minute review expire stops the transfer. Speech recognition can make mistakes and cannot verify who spoke.

## Try the recipient check

Start with an empty history and the default weekly budget. Open **Wallet → Check a purchase**.

1. Select **Shoes** at ₹3,000. Open **Check recipient**, choose **Try a lookalike**, then **Check recipient**. The ID `r1ya@demo` differs from Riya’s saved ID `riya@demo`, so payment is blocked.
2. Reopen **Check recipient** and choose **Use contact ID**, then **Check recipient**. Tap **Review purchase** to hear the budget, recipient and ID. Choose **Cancel** to keep the full ₹8,000.
3. Turn on **Check UPI request**. Tap **Listen** to hear the difference between ₹3,000 and ₹3,300. Decline it. The ₹300 extra appears separately from spending in **History**.

For a manual purchase, tap the confirmation button showing the amount. **Confirm by voice** is also available for eligible purchases up to ₹1,000. The app compares the requested ID with the selected fictional contact, ignoring letter case. It blocks unknown IDs, invalid formats and IDs belonging to other contacts.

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

To hear the wallet warn you, leave **Check UPI request** off, enter ₹4,000 and press Enter. Use **Listen** if your browser blocks autoplay. The public speech model uses the wallet speaker without the emotion tag.

## Sarvam features

Checkout, recipient prompts, budget checks and spoken receipts support 11 languages. Each of the hackathon's 11 product entries has a role in the prototype.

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
| **History → Dub in Hindi** | [Content Studio](dub.mjs) dubs an English recap of the last seven days' paid total. The app checks the Hindi subtitles for the amount and demo label before playback. Dubbing takes extra credits and may take a few minutes. |
| **History → Ask Cowork** | [Cowork](cowork.mjs) reviews seven-day totals and selects a tip in your language. VaaniPay verifies every returned figure and checks the tip against the supplied options. **Copy for Cowork** also works offline and lets you review the prompt before pasting it yourself. |

## Private demo agents

These two controls appear independently after you configure their settings and reload the page. Both were tested with live Sarvam services in English and Gujarati using synthetic examples. Neither agent can change the ledger.

### Talk to an agent

1. Create a private [Voice Agent](https://docs.sarvam.ai/voice-agents/deploy/sdks/web) with a string input named `checkout`. Include it in the model context and reference the variable in the instructions. Allow the checkout languages you want to test. Leave external tools and telephone routing off.
2. Tell the agent to explain the supplied demo snapshot in the selected language. Treat `price` as the agreed price, `cost` as the requested amount and `blocked` as final. Explain the weekly balance and any mismatch. Never request a PIN, authorize a payment or say a transfer occurred.
3. Commit a private agent version in Sarvam. Add `SARVAM_VOICE_ORG_ID`, `SARVAM_VOICE_WORKSPACE_ID`, `SARVAM_VOICE_APP_ID` and a dedicated [Voice Agents API key](https://docs.sarvam.ai/voice-agents/settings/api-key) as `SARVAM_VOICE_API_KEY` in `.env`.

Try a ₹250 purchase with ₹500 left this week. Ask “How much would I have left?” The screen shows ₹250 after payment. **Stop** ends the conversation. Use **Pay by voice** separately to make a simulated payment.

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
node --test
```

The tests use mocked provider responses and need no key. They cover the Monday reset, rent protection, recipient checks, voice commands, browser audio cleanup, localized prompts, history, translation checks, aggregate-only Cowork requests, cancellation and server routes.
